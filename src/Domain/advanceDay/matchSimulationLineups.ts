import type { Fixture } from "@/types/calendarTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import { DEFAULT_TACTICAL_STYLE } from "@/types/tacticsTypes";
import type { Squad } from "@/types/playerTypes";
import type { Formation } from "@/GameEngine/types";
import { getFormationSlots, type FormationShape } from "@/types/formationSlots";
import { DEFAULT_SIM_FORMATION_ID, formationForSimId } from "@/Domain/matchFormations";
import { autoFillLineup, buildSlotAlignedLineup } from "@/Domain/lineupHelpers";

function slotsFor(formation: Formation): ReturnType<typeof getFormationSlots> {
  return getFormationSlots(formation as unknown as FormationShape, "attacking");
}

function resolveLineup(squad: Squad, formation: Formation, savedLineup: string[]): string[] {
  const slots = slotsFor(formation);
  if (!savedLineup.length) return autoFillLineup(slots, squad.players);
  const aligned = buildSlotAlignedLineup(squad.players, savedLineup);
  return aligned.map((p) => p?.id ?? "");
}

/** Default 4-3-3 + autoFillLineup for clubs without a human manager's saved tactics. */
export function autoLineupDefaultFormation(squad: Squad): string[] {
  const formation = formationForSimId(DEFAULT_SIM_FORMATION_ID);
  return autoFillLineup(slotsFor(formation), squad.players);
}

/**
 * Resolve both teams independently. In a shared world each human manager's
 * formation and lineup are applied to their own club; every unmanaged club
 * continues to use the AI default. The offline career's manager tactics remain
 * supported through playerSquadId + tactics.
 */
export function computeMatchSimulationLineups(
  fixture: Fixture,
  homeSquad: Squad,
  awaySquad: Squad,
  playerSquadId: string | undefined,
  tactics: TacticsSave | null,
  managerTacticsByClub: Record<string, TacticsSave> = {},
): {
  homeFormation: Formation;
  homeLineup: string[];
  awayFormation: Formation;
  awayLineup: string[];
  homeTacticalStyle: TacticsSave["tactical_style"];
  awayTacticalStyle: TacticsSave["tactical_style"];
} {
  const defaultFormation = formationForSimId(DEFAULT_SIM_FORMATION_ID);
  const defaultTactics: TacticsSave = {
    formation: DEFAULT_SIM_FORMATION_ID,
    tactical_style: DEFAULT_TACTICAL_STYLE,
    lineup: [],
  };

  const resolveTeam = (
    squad: Squad,
    squadId: string,
    isSaveOwnerClub: boolean,
  ): { formation: Formation; lineup: string[] } => {
    const selected = managerTacticsByClub[squadId] ??
      (isSaveOwnerClub ? tactics : null) ??
      defaultTactics;
    const formation = formationForSimId(selected.formation);
    return {
      formation,
      lineup: resolveLineup(squad, formation, selected.lineup ?? []),
    };
  };

  const home = resolveTeam(homeSquad, fixture.home, fixture.home === playerSquadId);
  const away = resolveTeam(awaySquad, fixture.away, fixture.away === playerSquadId);

  // Keep the fallback explicit for malformed or future formation IDs.
  const homeTactics = managerTacticsByClub[fixture.home] ??
    (fixture.home === playerSquadId ? tactics : null) ?? defaultTactics;
  const awayTactics = managerTacticsByClub[fixture.away] ??
    (fixture.away === playerSquadId ? tactics : null) ?? defaultTactics;

  return {
    homeFormation: home.formation ?? defaultFormation,
    homeLineup: home.lineup,
    awayFormation: away.formation ?? defaultFormation,
    awayLineup: away.lineup,
    homeTacticalStyle: homeTactics.tactical_style,
    awayTacticalStyle: awayTactics.tactical_style,
  };
}
