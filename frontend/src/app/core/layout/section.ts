export type Section =
    | "dashboard"
    | "events"
    | "operations"
    | "profile"
    | "payments"
    | "participants"
    | "functions"
    | "admin"
    | "master-coordinators"
    | "master-logs"
    | "board-members"
    | "board-report";

export const sectionIcons: Record<Section, string> = {
  dashboard: "space_dashboard",
  events: "event",
  operations: "event",
  profile: "person",
  payments: "payments",
  participants: "groups",
  functions: "badge",
  admin: "admin_panel_settings",
  "master-coordinators": "supervisor_account",
  "master-logs": "history",
  "board-members": "business_center",
  "board-report": "assessment",
};
