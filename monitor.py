"""Build a CloudGuard report from GCE CPU telemetry and user-provided prices."""
import argparse
import json
import math
import re
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def pages(project, start, end, token):
    if not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project):
        raise ValueError("Invalid project ID")
    params = {
        "filter": f'metric.type="compute.googleapis.com/instance/cpu/utilization" AND resource.type="gce_instance" AND resource.labels.project_id="{project}"',
        "interval.startTime": start.isoformat(),
        "interval.endTime": end.isoformat(),
        "aggregation.alignmentPeriod": "3600s",
        "aggregation.perSeriesAligner": "ALIGN_MEAN",
        "view": "FULL",
    }
    endpoint = f"https://monitoring.googleapis.com/v3/projects/{project}/timeSeries?"
    while True:
        request = Request(endpoint + urlencode(params), headers={"Authorization": "Bearer " + token})
        with urlopen(request, timeout=30) as response:
            page = json.load(response)
        if page.get("executionErrors") or page.get("unreachable"):
            raise RuntimeError("Incomplete Monitoring response")
        yield page
        if not page.get("nextPageToken"):
            break
        params["pageToken"] = page["nextPageToken"]


def convert(source, rates):
    buckets = {}
    for page in source:
        for series in page.get("timeSeries", []):
            labels = series["resource"]["labels"]
            key = labels["instance_id"], labels["zone"]
            for point in series["points"]:
                hour = point["interval"]["endTime"]
                value = float(point["value"]["doubleValue"])
                if not 0 <= value <= 1:
                    raise ValueError(f"Unsupported utilization for {key}")
                samples = buckets.setdefault(key, {})
                if hour in samples and samples[hour] != value:
                    raise ValueError("Conflicting hourly samples")
                samples[hour] = value
    rows = []
    for (instance, zone), samples in sorted(buckets.items()):
        rate = float(rates[instance])
        if not math.isfinite(rate) or not 0 <= rate <= 10000:
            raise ValueError("Invalid hourly price")
        cpu = 100 * math.fsum(samples.values()) / len(samples)
        rows.append([instance, zone.rsplit("-", 1)[0], f"{rate:.8f}", str(len(samples)), f"{cpu:.6f}"])
    if not 1 <= len(rows) <= 500:
        raise ValueError("Expected 1–500 instances with samples")
    return {"data": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--fixture", type=Path)
    mode.add_argument("--project")
    parser.add_argument("--rates", type=Path, required=True)
    args = parser.parse_args()
    if args.fixture:
        source = json.loads(args.fixture.read_text())
    else:
        end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
        source = pages(args.project, end - timedelta(days=30), end, token)
    print(json.dumps(convert(source, json.loads(args.rates.read_text()))))

