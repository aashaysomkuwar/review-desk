import { z } from "zod";

export const actions = ["submit", "approve", "reject", "cancel"] as const;
export const roles = ["Creator", "Reviewer"] as const;
export type Role = (typeof roles)[number];
type Action = (typeof actions)[number];
export type Status =
  "Draft" | "Submitted" | "Approved" | "Rejected" | "Cancelled";
export type Item = {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  status: Status;
  log: { status: Status; by: string; at: number }[];
};
export type Workspace = { role: Role; items: Item[]; revision: number };
export const users = {
  Creator: { id: "alex", name: "Alex Chen" },
  Reviewer: { id: "maya", name: "Maya Patel" },
};
export const fields = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(100),
    description: z.string().trim().min(1, "Enter a description").max(720),
  })
  .strict();
export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
const rules: Record<Action, { role: Role; from: Status[]; to: Status }> = {
  submit: { role: "Creator", from: ["Draft"], to: "Submitted" },
  approve: { role: "Reviewer", from: ["Submitted"], to: "Approved" },
  reject: { role: "Reviewer", from: ["Submitted"], to: "Rejected" },
  cancel: { role: "Creator", from: ["Draft", "Submitted"], to: "Cancelled" },
};

export function draft(role: Role, values: unknown, at = Date.now()): Item {
  if (role !== "Creator")
    throw new Problem(403, "FORBIDDEN", "Only creators can draft requests.");
  return {
    ...fields.parse(values),
    id: crypto.randomUUID(),
    createdBy: users[role].id,
    status: "Draft",
    log: [{ status: "Draft", by: users[role].name, at }],
  };
}
export function transition(
  item: Item,
  role: Role,
  action: Action,
  at = Date.now(),
): Item {
  const rule = rules[action];
  if (
    role !== rule.role ||
    (role === "Creator" && users[role].id !== item.createdBy)
  )
    throw new Problem(
      403,
      "FORBIDDEN",
      "This user cannot perform that action.",
    );
  if (!rule.from.includes(item.status))
    throw new Problem(
      409,
      "INVALID_TRANSITION",
      "Cannot " + action + " a request in " + item.status + ".",
    );
  const event = { status: rule.to, by: users[role].name, at };
  return { ...item, status: rule.to, log: [...item.log, event] };
}
export function allowed(item: Item, role: Role) {
  return actions.filter(
    (action) =>
      rules[action].role === role &&
      rules[action].from.includes(item.status) &&
      (role === "Reviewer" || item.createdBy === users[role].id),
  );
}
export function seed(): Workspace {
  const examples: [string, string, Action[]][] = [
    [
      "Usability testing budget",
      "Recruit six participants for the mobile checkout study. The research team requests $300 in gift cards before the next sprint.",
      ["submit"],
    ],
    [
      "Analytics workspace access",
      "Grant read-only access to the product analytics workspace for the onboarding review.",
      ["submit"],
    ],
    [
      "New starter equipment",
      "Order a USB-C dock and a monitor for the new design hire.",
      [],
    ],
    [
      "Workshop room booking",
      "Reserve the studio for a half-day planning session next Thursday.",
      ["submit", "approve"],
    ],
    [
      "Conference travel",
      "Book train tickets for the annual design conference.",
      ["submit", "approve"],
    ],
    [
      "Prototype hosting plan",
      "Upgrade the test environment for the partner preview.",
      ["submit", "reject"],
    ],
  ];
  return {
    role: "Creator",
    revision: 0,
    items: examples.map(([title, description, steps], i) => {
      const start = Date.now() - (i + 1) * 7200000;
      return steps.reduce(
        (item, action, k) =>
          transition(
            item,
            rules[action].role,
            action,
            start + (k + 1) * 900000,
          ),
        draft("Creator", { title, description }, start),
      );
    }),
  };
}
