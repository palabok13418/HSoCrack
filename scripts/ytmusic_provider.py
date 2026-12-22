#!/usr/bin/env python3
"""Small JSON-lines bridge between the Node.js bot and ytmusicapi.

Credentials are read only from environment variables or a private OAuth file.
The bridge never prints authentication material to stdout or stderr.
"""
from __future__ import annotations

import json
import os
import sys


def create_client():
    try:
        from ytmusicapi import OAuthCredentials, YTMusic
    except ImportError as exc:
        raise RuntimeError(
            "ytmusicapi is not installed. Run: python3 -m pip install -r requirements.txt"
        ) from exc

    auth = None
    oauth_json = os.environ.get("YTMUSIC_OAUTH_JSON", "").strip()
    oauth_file = os.environ.get("YTMUSIC_OAUTH_FILE", "").strip()
    if oauth_json:
        try:
            auth = json.loads(oauth_json)
        except json.JSONDecodeError as exc:
            raise RuntimeError("YTMUSIC_OAUTH_JSON must contain valid OAuth JSON.") from exc
    elif oauth_file:
        if not os.path.isfile(oauth_file):
            raise RuntimeError("YTMUSIC_OAUTH_FILE does not point to a readable file.")
        auth = oauth_file

    client_id = os.environ.get("YTMUSIC_CLIENT_ID", "").strip()
    client_secret = os.environ.get("YTMUSIC_CLIENT_SECRET", "").strip()
    credentials = None
    if client_id or client_secret:
        if not client_id or not client_secret:
            raise RuntimeError("Set both YTMUSIC_CLIENT_ID and YTMUSIC_CLIENT_SECRET for OAuth refresh.")
        credentials = OAuthCredentials(client_id=client_id, client_secret=client_secret)

    return YTMusic(auth, oauth_credentials=credentials)


def normalize_result(item):
    artists = item.get("artists") or []
    artist_names = [
        str(entry.get("name", "")).strip()
        for entry in artists
        if isinstance(entry, dict) and entry.get("name")
    ]
    album = item.get("album") or {}
    album_name = album.get("name", "") if isinstance(album, dict) else str(album)
    thumbnails = item.get("thumbnails") or []
    thumbnail = thumbnails[-1].get("url") if thumbnails and isinstance(thumbnails[-1], dict) else None
    return {
        "videoId": item.get("videoId") or "",
        "title": item.get("title") or "",
        "artists": [{"name": name} for name in artist_names],
        "album": {"name": album_name},
        "duration_seconds": item.get("duration_seconds") or item.get("duration"),
        "thumbnails": [{"url": thumbnail}] if thumbnail else [],
    }


def main():
    try:
        request = json.loads(sys.stdin.readline())
        action = request.get("action")
        client = create_client()
        if action == "search":
            query = str(request.get("query", "")).strip()
            limit = max(1, min(20, int(request.get("limit", 8))))
            if not query:
                raise RuntimeError("Search query is required.")
            results = client.search(query, filter="songs", limit=limit)
            payload = {"ok": True, "tracks": [normalize_result(x) for x in results if isinstance(x, dict)]}
        elif action == "test":
            authenticated = bool(os.environ.get("YTMUSIC_OAUTH_FILE") or os.environ.get("YTMUSIC_OAUTH_JSON"))
            library_checked = False
            if authenticated:
                client.get_library_playlists(limit=1)
                library_checked = True
            results = client.search("instrumental", filter="songs", limit=1)
            payload = {
                "ok": True,
                "authenticated": authenticated and library_checked,
                "catalogueResults": len(results),
            }
        else:
            raise RuntimeError("Unsupported ytmusicapi bridge action.")
        sys.stdout.write(json.dumps(payload, separators=(",", ":")) + "\n")
    except Exception as exc:  # Keep errors concise; never dump request headers or tokens.
        sys.stdout.write(json.dumps({"ok": False, "error": str(exc)[:500]}, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
