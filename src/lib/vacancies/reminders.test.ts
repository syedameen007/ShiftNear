import { describe, expect, it } from "vitest";
import { determineVacancyReminderAction } from "@/lib/vacancies/reminders";

describe("vacancy reminder and auto-pause engine", () => {
  const baseDate = new Date("2026-12-01T09:00:00.000Z");

  it("returns NONE before day 3", () => {
    const action = determineVacancyReminderAction(
      {
        status: "ACTIVE",
        published_at: baseDate,
        last_confirmed_at: baseDate,
        reminder_cycle_started_at: baseDate,
        reminder_stage: 0,
        created_at: baseDate,
        application_deadline: new Date("2026-12-20T09:00:00.000Z"),
        vacancy_expires_at: new Date("2026-12-25T09:00:00.000Z"),
      },
      new Date("2026-12-03T09:00:00.000Z"),
    );
    expect(action).toBe("NONE");
  });

  it("triggers DAY_3 reminder on day 3", () => {
    const action = determineVacancyReminderAction(
      {
        status: "ACTIVE",
        published_at: baseDate,
        last_confirmed_at: baseDate,
        reminder_cycle_started_at: baseDate,
        reminder_stage: 0,
        created_at: baseDate,
        application_deadline: new Date("2026-12-20T09:00:00.000Z"),
        vacancy_expires_at: new Date("2026-12-25T09:00:00.000Z"),
      },
      new Date("2026-12-04T09:00:00.000Z"),
    );
    expect(action).toBe("DAY_3");
  });

  it("triggers DAY_6 reminder on day 6 when stage < 2", () => {
    const action = determineVacancyReminderAction(
      {
        status: "ACTIVE",
        published_at: baseDate,
        last_confirmed_at: baseDate,
        reminder_cycle_started_at: baseDate,
        reminder_stage: 1,
        created_at: baseDate,
        application_deadline: new Date("2026-12-20T09:00:00.000Z"),
        vacancy_expires_at: new Date("2026-12-25T09:00:00.000Z"),
      },
      new Date("2026-12-07T09:00:00.000Z"),
    );
    expect(action).toBe("DAY_6");
  });

  it("auto-pauses on day 7+ after second reminder", () => {
    const action = determineVacancyReminderAction(
      {
        status: "ACTIVE",
        published_at: baseDate,
        last_confirmed_at: baseDate,
        reminder_cycle_started_at: baseDate,
        reminder_stage: 2,
        created_at: baseDate,
        application_deadline: new Date("2026-12-20T09:00:00.000Z"),
        vacancy_expires_at: new Date("2026-12-25T09:00:00.000Z"),
      },
      new Date("2026-12-08T10:00:00.000Z"),
    );
    expect(action).toBe("AUTO_PAUSE");
  });

  it("skips paused or filled vacancies", () => {
    const action = determineVacancyReminderAction(
      {
        status: "PAUSED",
        published_at: baseDate,
        last_confirmed_at: baseDate,
        reminder_cycle_started_at: baseDate,
        reminder_stage: 2,
        created_at: baseDate,
        application_deadline: new Date("2026-12-20T09:00:00.000Z"),
        vacancy_expires_at: new Date("2026-12-25T09:00:00.000Z"),
      },
      new Date("2026-12-10T10:00:00.000Z"),
    );
    expect(action).toBe("NONE");
  });
});
