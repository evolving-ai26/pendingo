"""Gmail tools. Sending and deleting always ask you for confirmation first."""
import base64
from email.message import EmailMessage
from app.integrations.google_auth import get_service, confirm

def list_recent_emails(max_results: int = 5, query: str = "") -> str:
    """List recent emails (id, sender, subject, date). `query` uses Gmail search syntax, e.g. 'is:unread'."""
    svc = get_service("gmail", "v1")
    msgs = svc.users().messages().list(userId="me", maxResults=max_results, q=query).execute().get("messages", [])
    lines = []
    for m in msgs:
        d = svc.users().messages().get(userId="me", id=m["id"], format="metadata",
                                       metadataHeaders=["From", "Subject", "Date"]).execute()
        h = {x["name"]: x["value"] for x in d["payload"]["headers"]}
        lines.append(f"id={m['id']} | {h.get('From')} | {h.get('Subject')} | {h.get('Date')}")
    return "\n".join(lines) or "No emails found."

def read_email(email_id: str) -> str:
    """Read the plain-text body of one email by its id."""
    svc = get_service("gmail", "v1")
    d = svc.users().messages().get(userId="me", id=email_id, format="full").execute()
    def find(part):
        if part.get("mimeType") == "text/plain" and part["body"].get("data"):
            return base64.urlsafe_b64decode(part["body"]["data"]).decode("utf-8", "ignore")
        for p in part.get("parts", []):
            t = find(p)
            if t:
                return t
        return ""
    return (find(d["payload"]) or d.get("snippet", ""))[:3000]

def send_email(to: str, subject: str, body: str) -> str:
    """Send a plain-text email. The user is asked to confirm before it is sent."""
    if not confirm(f"SEND email to {to} | subject: {subject}\n  ---\n  {body}\n  ---"):
        return "User declined. Email NOT sent."
    msg = EmailMessage()
    msg["To"], msg["Subject"] = to, subject
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode()
    get_service("gmail", "v1").users().messages().send(userId="me", body={"raw": raw}).execute()
    return f"Email sent to {to}."

def delete_email(email_id: str) -> str:
    """Move an email to Trash (recoverable for 30 days). The user is asked to confirm first."""
    if not confirm(f"MOVE email id={email_id} to TRASH"):
        return "User declined. Email NOT deleted."
    get_service("gmail", "v1").users().messages().trash(userId="me", id=email_id).execute()
    return "Email moved to Trash."
