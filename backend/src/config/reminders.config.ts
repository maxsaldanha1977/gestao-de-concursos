export const rsvpPurpose = "event-attendance-rsvp";

export const rsvpRetryMs = 15 * 60_000;

export const rsvpCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
