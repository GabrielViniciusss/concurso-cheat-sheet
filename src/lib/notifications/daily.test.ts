import { describe, expect, it } from "vitest";
import { dateReminders, radarMatchNotice, radarMatchWindow, relativeTime, reminderDateRange } from "./daily";

const exam = { userExamId: "ue-1", userId: "u-1", title: "TRT 6", registrationEnd: null, examDate: null };

describe("dateReminders", () => {
  it("reminds 3 days before and on the last day of registration", () => {
    const [three] = dateReminders({ ...exam, registrationEnd: "2027-01-10" }, "2027-01-07");
    expect(three).toMatchObject({
      userId: "u-1",
      kind: "registration_deadline",
      title: "Inscrições terminam em 3 dias: TRT 6",
      href: "/concursos/ue-1",
      dedupe: "registration_deadline:ue-1:2027-01-10:3",
    });
    expect(three.body).toContain("10 de janeiro de 2027");
    const [today] = dateReminders({ ...exam, registrationEnd: "2027-01-10" }, "2027-01-10");
    expect(today.title).toBe("Inscrições terminam hoje: TRT 6");
    expect(today.dedupe).toBe("registration_deadline:ue-1:2027-01-10:0");
  });

  it("reminds 7 days before and on the eve of the exam", () => {
    expect(dateReminders({ ...exam, examDate: "2027-02-14" }, "2027-02-07")[0]).toMatchObject({
      kind: "exam_date",
      title: "Prova em 7 dias: TRT 6",
      dedupe: "exam_date:ue-1:2027-02-14:7",
    });
    expect(dateReminders({ ...exam, examDate: "2027-02-14" }, "2027-02-13")[0].title).toBe("A prova é amanhã: TRT 6");
  });

  it("stays quiet on other days and without dates", () => {
    expect(dateReminders({ ...exam, registrationEnd: "2027-01-10", examDate: "2027-02-14" }, "2027-01-08")).toEqual([]);
    expect(dateReminders(exam, "2027-01-08")).toEqual([]);
    expect(dateReminders({ ...exam, registrationEnd: "2027-01-10" }, "2027-01-11")).toEqual([]);
  });

  it("sends both when the dates line up", () => {
    expect(dateReminders({ ...exam, registrationEnd: "2027-01-10", examDate: "2027-01-14" }, "2027-01-07")).toHaveLength(2);
  });

  it("queries a range covering every reminder day with a margin", () => {
    expect(reminderDateRange("2027-01-10")).toEqual({ from: "2027-01-09", to: "2027-01-18" });
  });
});

describe("radarMatchWindow", () => {
  it("ends at the last 15:00 UTC and spans 24 h", () => {
    expect(radarMatchWindow(new Date("2027-03-02T15:20:00Z"))).toEqual({
      from: "2027-03-01T15:00:00.000Z",
      to: "2027-03-02T15:00:00.000Z",
      day: "2027-03-02",
    });
  });

  it("before 15:00 UTC it is yesterday's window", () => {
    expect(radarMatchWindow(new Date("2027-03-02T09:00:00Z"))).toEqual({
      from: "2027-02-28T15:00:00.000Z",
      to: "2027-03-01T15:00:00.000Z",
      day: "2027-03-01",
    });
  });

  it("back-to-back days leave no gap", () => {
    const first = radarMatchWindow(new Date("2027-03-01T15:59:00Z"));
    const second = radarMatchWindow(new Date("2027-03-02T15:01:00Z"));
    expect(second.from).toBe(first.to);
  });
});

describe("radarMatchNotice", () => {
  const saved = { id: "f-1", userId: "u-1", name: "TI no Nordeste", filter: { q: "ti", region: "nordeste" as const } };

  it("summarizes the matches with a link to the filter", () => {
    expect(radarMatchNotice(saved, ["A", "B", "C", "D", "E"], "2027-03-02")).toEqual({
      userId: "u-1",
      kind: "radar_match",
      title: "5 concursos novos para “TI no Nordeste”",
      body: "A; B; C e mais 2.",
      href: "/radar?busca=ti&regiao=nordeste",
      dedupe: "radar_match:f-1:2027-03-02",
    });
    expect(radarMatchNotice(saved, ["A"], "2027-03-02")?.title).toBe("1 concurso novo para “TI no Nordeste”");
  });

  it("nothing new, no notice; a link too long falls back to the Radar", () => {
    expect(radarMatchNotice(saved, [], "2027-03-02")).toBeNull();
    const long = { ...saved, filter: { q: "á".repeat(120), role: "é".repeat(120) } };
    expect(radarMatchNotice(long, ["A"], "2027-03-02")?.href).toBe("/radar");
  });
});

describe("relativeTime", () => {
  const now = new Date("2027-03-10T15:00:00Z");
  const tz = "America/Recife";

  it("minutes and hours", () => {
    expect(relativeTime("2027-03-10T14:59:40Z", tz, now)).toBe("agora");
    expect(relativeTime("2027-03-10T14:55:00Z", tz, now)).toBe("há 5 min");
    expect(relativeTime("2027-03-10T12:00:00Z", tz, now)).toBe("há 3 h");
  });

  it("days in the person's time zone, then the date", () => {
    expect(relativeTime("2027-03-09T10:00:00Z", tz, now)).toBe("ontem");
    expect(relativeTime("2027-03-06T10:00:00Z", tz, now)).toBe("há 4 dias");
    expect(relativeTime("2027-02-01T10:00:00Z", tz, now)).toBe("1 de fev.");
    expect(relativeTime("2026-12-01T10:00:00Z", tz, now)).toBe("1 de dez. de 2026");
  });
});
