import { describe, expect, test } from "bun:test";
import { computeMatchSimulationLineups } from "@/Domain/advanceDay/matchSimulationLineups";
import { formationForSimId, DEFAULT_SIM_FORMATION_ID } from "@/Domain/matchFormations";
import type { Fixture } from "@/types/calendarTypes";
import type { Squad } from "@/types/playerTypes";
import type { TacticsSave } from "@/types/tacticsTypes";

const fixture: Fixture = {
  id: "fixture-1",
  date: "2026-07-01",
  competition: "test_league",
  round: 1,
  home: "club-home",
  away: "club-away",
  played: false,
  result: null,
};

const home = { id: "club-home", players: [] } as unknown as Squad;
const away = { id: "club-away", players: [] } as unknown as Squad;

describe("shared-world match lineups", () => {
  test("uses each human manager's own formation", () => {
    const homeTactics: TacticsSave = {
      formation: "4-4-2",
      tactical_style: "possession",
      lineup: [],
    };
    const awayTactics: TacticsSave = {
      formation: "3-5-2",
      tactical_style: "counter_attack",
      lineup: [],
    };

    const result = computeMatchSimulationLineups(
      fixture,
      home,
      away,
      undefined,
      null,
      {
        "club-home": homeTactics,
        "club-away": awayTactics,
      },
    );

    expect(result.homeFormation).toEqual(formationForSimId("4-4-2"));
    expect(result.awayFormation).toEqual(formationForSimId("3-5-2"));
    expect(result.homeTacticalStyle).toBe("possession");
    expect(result.awayTacticalStyle).toBe("counter_attack");
    expect(result.homeLineup).toHaveLength(11);
    expect(result.awayLineup).toHaveLength(11);
  });

  test("keeps unmanaged clubs on the default AI formation", () => {
    const result = computeMatchSimulationLineups(
      fixture,
      home,
      away,
      undefined,
      null,
    );
    expect(result.homeFormation).toEqual(formationForSimId(DEFAULT_SIM_FORMATION_ID));
    expect(result.awayFormation).toEqual(formationForSimId(DEFAULT_SIM_FORMATION_ID));
    expect(result.homeTacticalStyle).toBe("balanced");
    expect(result.awayTacticalStyle).toBe("balanced");
  });

  test("keeps the offline career manager's saved tactics", () => {
    const tactics: TacticsSave = {
      formation: "4-2-3-1",
      tactical_style: "high_press",
      lineup: [],
    };
    const result = computeMatchSimulationLineups(
      fixture,
      home,
      away,
      "club-home",
      tactics,
    );
    expect(result.homeFormation).toEqual(formationForSimId("4-2-3-1"));
    expect(result.awayFormation).toEqual(formationForSimId(DEFAULT_SIM_FORMATION_ID));
  });
});
