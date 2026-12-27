"""Google Calendar tools, including meetings with a Google Meet link."""
import uuid
from datetime import datetime, timedelta, timezone
from app.integrations.google_auth import get_service, confirm

TIMEZONE = "Asia/Kolkata"  # change to your timezone, e.g. "America/New_York"

def list_upcoming_events(max_results: int = 10) -> str:
    """List upcoming calendar events with their ids."""
    svc = get_service("calendar", "v3")
    now = datetime.now(timezone.utc).isoformat()
    items = svc.events().list(calendarId="primary", timeMin=now, maxResults=max_results,
                              singleEvents=True, orderBy="startTime").execute().get("items", [])
    return "\n".join(f"id={e['id']} | {e['summary'] if 'summary' in e else '(no title)'} | "
                     f"{e['start'].get('dateTime', e['start'].get('date'))}" for e in items) or "No upcoming events."

def schedule_meeting(title: str, date: str, start_time: str, duration_minutes: int = 30,
                     attendees: str = "", description: str = "") -> str:
    """Schedule a meeting with a Google Meet link. date=YYYY-MM-DD, start_time=HH:MM (24h),
    attendees = comma-separated emails (they get an invite). The user is asked to confirm first."""
    people = [a.strip() for a in attendees.split(",") if a.strip()]
    if not confirm(f"SCHEDULE '{title}' on {date} at {start_time} for {duration_minutes} min, invite: {people or 'nobody'}"):
        return "User declined. Meeting NOT scheduled."
    start = datetime.fromisoformat(f"{date}T{start_time}")
    end = start + timedelta(minutes=duration_minutes)
    body = {
        "summary": title, "description": description,
        "start": {"dateTime": start.isoformat(), "timeZone": TIMEZONE},
        "end": {"dateTime": end.isoformat(), "timeZone": TIMEZONE},
        "attendees": [{"email": p} for p in people],
        "conferenceData": {"createRequest": {"requestId": str(uuid.uuid4()),
                                             "conferenceSolutionKey": {"type": "hangoutsMeet"}}},
    }
    e = get_service("calendar", "v3").events().insert(
        calendarId="primary", body=body, conferenceDataVersion=1, sendUpdates="all").execute()
    return f"Scheduled. Meet link: {e.get('hangoutLink', 'n/a')} | event id={e['id']}"

def cancel_event(event_id: str) -> str:
    """Delete a calendar event by id (attendees are notified). The user is asked to confirm first."""
    if not confirm(f"DELETE calendar event id={event_id}"):
        return "User declined. Event NOT deleted."
    get_service("calendar", "v3").events().delete(calendarId="primary", eventId=event_id, sendUpdates="all").execute()
    return "Event deleted."
