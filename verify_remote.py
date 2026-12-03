"""
Verify remote GitHub PR analytics and branch state for the repository.
Supports HTTPS/SSH remote parsing, GITHUB_TOKEN / GH_TOKEN auth, and full Link-header pagination.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


def parse_github_remote(remote_url: str) -> Tuple[str, str]:
    url = remote_url.strip()
    scp_match = re.match(r"^[^@]+@([^:]+):([^/]+)/([^/]+?)(?:\.git)?/?$", url)
    if scp_match:
        return scp_match.group(2), scp_match.group(3)

    https_match = re.match(r"^https?://[^/]+/([^/]+)/([^/]+?)(?:\.git)?/?$", url)
    if https_match:
        return https_match.group(1), https_match.group(2)

    raise ValueError(f"Unsupported GitHub remote URL: {remote_url}")


def get_origin_repo() -> Tuple[str, str]:
    remote_url = subprocess.check_output(
        ["git", "remote", "get-url", "origin"], text=True
    ).strip()
    return parse_github_remote(remote_url)


def load_token() -> Optional[str]:
    for env_key in ("GITHUB_TOKEN", "GH_TOKEN"):
        val = os.environ.get(env_key, "").strip()
        if val:
            return val
    try:
        cli_tok = subprocess.check_output(["gh", "auth", "token"], text=True).strip()
        if cli_tok:
            return cli_tok
    except Exception:
        pass
    return None


def parse_next_link(link_header: Optional[str]) -> Optional[str]:
    if not link_header:
        return None
    for part in link_header.split(","):
        match = re.search(r'<([^>]+)>\s*;\s*rel="next"', part.strip())
        if match:
            return match.group(1)
    return None


def fetch_all_prs(owner: str, repo: str, token: Optional[str]) -> List[Dict[str, Any]]:
    url: Optional[str] = (
        f"https://api.github.com/repos/{owner}/{repo}/pulls"
        "?state=all&per_page=100&page=1&sort=created&direction=asc"
    )
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "WebOS-Remote-Verifier/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    prs: List[Dict[str, Any]] = []
    seen = set()
    while url:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=20) as resp:
            items = json.loads(resp.read().decode("utf-8"))
            link_header = resp.headers.get("Link")
        for item in items:
            num = item["number"]
            if num not in seen:
                seen.add(num)
                prs.append(item)
        url = parse_next_link(link_header)
    return prs


def main() -> None:
    owner, repo = get_origin_repo()
    token = load_token()
    prs = fetch_all_prs(owner, repo, token)

    open_count = sum(1 for p in prs if p.get("state") == "open")
    merged_count = sum(1 for p in prs if p.get("merged_at") is not None)
    closed_unmerged_count = sum(
        1 for p in prs if p.get("state") == "closed" and p.get("merged_at") is None
    )

    print(f"Repository: {owner}/{repo}")
    print(
        f"Total PRs: {len(prs)} | Open: {open_count} | Merged: {merged_count} | Closed (unmerged): {closed_unmerged_count}"
    )

    branches = subprocess.check_output(
        ["git", "ls-remote", "--heads", "origin"], text=True
    ).strip().splitlines()
    print(f"Remote branches on origin: {len(branches)}")

    status = subprocess.check_output(["git", "status", "--short"], text=True).strip()
    print("Local working tree clean:", "YES" if not status else f"Uncommitted items: {status}")


if __name__ == "__main__":
    main()
