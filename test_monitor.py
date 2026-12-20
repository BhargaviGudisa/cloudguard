import unittest
from unittest.mock import patch
from datetime import datetime, timezone
import json
from pathlib import Path
from monitor import convert, pages


class MonitorTests(unittest.TestCase):
    def setUp(self):
        self.source = json.loads(Path("fixtures/pages.json").read_text())
        self.rates = json.loads(Path("fixtures/rates.json").read_text())

    def test_overlapping_pages(self):
        report = convert(self.source * 2, self.rates)
        self.assertEqual(report["data"][0][1:], ["us-east1", "0.42000000", "2", "25.000000"])

    def test_missing_price_and_empty_window(self):
        with self.assertRaises(KeyError):
            convert(self.source, {})
        with self.assertRaises(ValueError):
            convert([], self.rates)

    @patch("monitor.urlopen")
    def test_pagination(self, fetch):
        now = datetime.now(timezone.utc)
        fetch.return_value.__enter__.return_value.read.side_effect = [
            '{"nextPageToken":"another"}', '{}'
        ]
        self.assertEqual(len(list(pages("sample-project", now, now, "fake"))), 2)
        self.assertIn("pageToken=another", fetch.call_args.args[0].full_url)

