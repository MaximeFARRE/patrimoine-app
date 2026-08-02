#!/usr/bin/env python3
import sys
import argparse
import json
import shutil
import io
import os
import asyncio
import csv
from pathlib import Path
from importlib.metadata import version

# Import pytr modules
try:
    from pytr.api import TradeRepublicApi, BASE_DIR, CREDENTIALS_FILE
    from pytr.account import login
    from pytr.timeline import Timeline
    from pytr.event import Event
    from pytr.transactions import TransactionExporter
except ImportError as e:
    print(json.dumps({"success": False, "error": f"Failed to import pytr: {str(e)}"}))
    sys.exit(1)

def cmd_status(args):
    # Check if credentials file exists
    if not CREDENTIALS_FILE.is_file():
        print(json.dumps({"success": True, "connected": False, "reason": "No credentials file"}))
        return

    try:
        # Try to resume web session using saved credentials/cookies
        tr = TradeRepublicApi(save_cookies=True)
        if tr.resume_websession():
            print(json.dumps({"success": True, "connected": True, "phone_no": tr.phone_no}))
        else:
            print(json.dumps({"success": True, "connected": False, "reason": "Web session expired"}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

def cmd_initiate(args):
    if not args.phone or not args.pin:
        print(json.dumps({"success": False, "error": "Phone number and PIN are required"}))
        return

    try:
        # Use playwright by default or manual token
        waf_token = args.waf_token if args.waf_token else "playwright"
        
        # Instantiate API and set WAF token / method
        tr = TradeRepublicApi(phone_no=args.phone, pin=args.pin, save_cookies=True, waf_token=waf_token)
        
        countdown = tr.initiate_weblogin()
        
        # Save temporary session cookies containing WAF token
        BASE_DIR.mkdir(parents=True, exist_ok=True)
        tr.save_websession()
        
        print(json.dumps({
            "success": True,
            "processId": tr._process_id,
            "countdown": countdown
        }))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

def cmd_complete(args):
    if not args.phone or not args.pin or not args.process_id or not args.code:
        print(json.dumps({"success": False, "error": "Phone, PIN, process-id and 2FA code are required"}))
        return

    try:
        tr = TradeRepublicApi(phone_no=args.phone, pin=args.pin, save_cookies=True)
        
        # Load the intermediate session cookies
        if tr._cookies_file.exists():
            tr._websession.cookies.load(ignore_discard=True)
            
        tr._process_id = args.process_id
        tr.complete_weblogin(args.code)
        
        # Storing credentials to default pytr path for future usage
        BASE_DIR.mkdir(parents=True, exist_ok=True)
        with open(CREDENTIALS_FILE, "w") as f:
            f.writelines([args.phone + "\n", args.pin + "\n"])
            
        print(json.dumps({"success": True}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

def cmd_sync(args):
    try:
        # Attempt to login using standard config path
        if not CREDENTIALS_FILE.is_file():
            print(json.dumps({"success": False, "error": "No credentials file, please login first", "reason": "credentials_required"}))
            return
            
        tr = login(store_credentials=True)
        
        # Fetch timeline events
        tl = Timeline(
            tr,
            Path("."), # ignored output dir for standard export
            0.0, # not_before
            float("inf"), # not_after
            False, # store_event_database
            False, # scan_for_duplicates
            False, # dump_raw_data
        )
        
        # Run event loop to download timeline
        asyncio.run(tl.tl_loop())
        events = tl.events
        
        # Export as CSV using the TransactionExporter and enrich it with account information
        # from the raw Trade Republic event details when available.
        exporter = TransactionExporter(lang="en", date_with_time=True, decimal_localization=False)
        f = io.StringIO()
        writer = csv.DictWriter(
            f,
            fieldnames=[*exporter.fields(), "Account"],
            delimiter=";",
            lineterminator="\n",
        )
        writer.writeheader()
        sorted_events = sorted(events, key=lambda item: item.get("timestamp", ""))
        for item in sorted_events:
            account_name = infer_account_name(item)
            event = Event.from_dict(normalize_event_for_pytr(item))
            for row in exporter.from_event(event):
                writer.writerow({**row, "Account": account_name})
        csv_content = f.getvalue()
        
        # We output a success envelope wrapping the CSV content
        print(json.dumps({
            "success": True,
            "csv": csv_content
        }))
    except Exception as e:
        # Check if error indicates session expiration
        err_msg = str(e)
        reason = "sync_failed"
        if "Unauthorized" in err_msg or "login" in err_msg.lower() or "session" in err_msg.lower():
            reason = "credentials_required"
        print(json.dumps({"success": False, "error": err_msg, "reason": reason}))

def cmd_reset(args):
    try:
        if BASE_DIR.exists():
            shutil.rmtree(BASE_DIR)
        print(json.dumps({"success": True}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

def infer_account_name(event):
    for section in event.get("details", {}).get("sections", []):
        if section.get("title") not in ["Übersicht", "Overview"]:
            continue
        for item in section.get("data", []):
            if item.get("title") in ["Portfolio", "Depot", "Account"]:
                text = item.get("detail", {}).get("text") or item.get("detail", {}).get("displayValue", {}).get("text")
                if text:
                    if "pea" in text.lower():
                        return "Trade Republic PEA"
                    if text.lower() in ["brokerage", "cto"] or "titre" in text.lower():
                        return "Trade Republic CTO"
                    return f"Trade Republic {text}"

    title = str(event.get("title", ""))
    if "PEA" in title.upper():
        return "Trade Republic PEA"

    return ""

def normalize_event_for_pytr(event):
    if event.get("eventType") is None:
        return {**event, "eventType": ""}
    return event

def cmd_version(args):
    try:
        ver = version("pytr")
        print(json.dumps({"success": True, "version": ver}))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}))

def main():
    parser = argparse.ArgumentParser(description="Trade Republic API Automation Bridge")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # status command
    subparsers.add_parser("status")

    # initiate command
    p_init = subparsers.add_parser("initiate")
    p_init.add_argument("--phone", required=True)
    p_init.add_argument("--pin", required=True)
    p_init.add_argument("--waf-token")

    # complete command
    p_comp = subparsers.add_parser("complete")
    p_comp.add_argument("--phone", required=True)
    p_comp.add_argument("--pin", required=True)
    p_comp.add_argument("--process-id", required=True)
    p_comp.add_argument("--code", required=True)

    # sync command
    subparsers.add_parser("sync")

    # reset command
    subparsers.add_parser("reset")

    # version command
    subparsers.add_parser("version")

    args = parser.parse_args()

    if args.command == "status":
        cmd_status(args)
    elif args.command == "initiate":
        cmd_initiate(args)
    elif args.command == "complete":
        cmd_complete(args)
    elif args.command == "sync":
        cmd_sync(args)
    elif args.command == "reset":
        cmd_reset(args)
    elif args.command == "version":
        cmd_version(args)

if __name__ == "__main__":
    main()
