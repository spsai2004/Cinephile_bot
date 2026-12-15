#!/usr/bin/env python3
"""
Persistent SQLite 3 JSON-RPC bridge for Cinephile Bot local development and testing.
Uses Python's built-in sqlite3 module with WAL mode and foreign key enforcement.
"""
import json
import os
import sqlite3
import sys


def main():
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: sqlite_bridge.py <db_path>\n")
        sys.exit(1)

    db_path = sys.argv[1]
    parent = os.path.dirname(os.path.abspath(db_path))
    if parent and not os.path.exists(parent):
        os.makedirs(parent, exist_ok=True)

    conn = sqlite3.connect(db_path, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            op = req.get("op")
            sql = req.get("sql", "")
            params = req.get("params", [])

            if op == "exec":
                conn.executescript(sql)
                resp = {"id": req_id, "ok": True}
            elif op == "all":
                cur = conn.execute(sql, params)
                rows = [dict(r) for r in cur.fetchall()]
                resp = {"id": req_id, "ok": True, "rows": rows}
            elif op == "get":
                cur = conn.execute(sql, params)
                row = cur.fetchone()
                resp = {"id": req_id, "ok": True, "row": dict(row) if row else None}
            elif op == "run":
                cur = conn.execute(sql, params)
                resp = {
                    "id": req_id,
                    "ok": True,
                    "changes": cur.rowcount,
                    "lastrowid": cur.lastrowid,
                }
            elif op == "close":
                conn.close()
                resp = {"id": req_id, "ok": True}
                sys.stdout.write(json.dumps(resp) + "\n")
                sys.stdout.flush()
                break
            else:
                resp = {"id": req_id, "ok": False, "error": f"Unknown op: {op}"}
        except Exception as exc:
            resp = {"id": req_id, "ok": False, "error": str(exc)}

        sys.stdout.write(json.dumps(resp) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
