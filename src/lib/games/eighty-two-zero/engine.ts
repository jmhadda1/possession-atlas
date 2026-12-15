import "server-only";

 

import type {

  CategoryGrades,

  FilmRoom,

  LineupEvaluation,

  PlayerEra,

} from "@/lib/games/eighty-two-zero/types";

 

 

// ==========================================================

// HOOPTHEORY 82-0 LINEUP ENGINE V4.1

// ==========================================================

//

// CORE IDEA

//

// Talent answers:

//

//   "How dominant are these individual player-eras?"

//

// Fit answers:

//

//   "How well can these five actually play together?"

//

// V4 improves possession compatibility.

//

// HIGH SCORING != BALL DOMINANCE

// HIGH USAGE   != BAD FIT

//

// A scorer can still fit extremely well if he:

//

//   - moves without the ball

//   - spaces the floor

//   - finishes plays instead of initiating every possession

//   - defends

//   - complements the primary creator

//

// Possession conflict should occur only when several players

// simultaneously NEED control of the offense.

//

// ==========================================================

 

 

// ==========================================================

// BASIC HELPERS

// ==========================================================

 

function clamp(

  value: number,

  minimum = 0,

  maximum = 100

): number {

  return Math.max(

    minimum,

    Math.min(

      maximum,

      value

    )

  );

}

 

 

function round(

  value: number

): number {

  return Math.round(

    value

  );

}

 

 

function average(

  values: number[]

): number {

  if (

    values.length === 0

  ) {

    return 0;

  }

 

  return (

    values.reduce(

      (

        total,

        value

      ) =>

        total + value,

      0

    ) /

    values.length

  );

}

 

 

function sortedDescending(

  values: number[]

): number[] {

  return [

    ...values,

  ].sort(

    (

      a,

      b

    ) =>

      b - a

  );

}

 

 

function topAverage(

  values: number[],

  count: number

): number {

  return average(

    sortedDescending(

      values

    ).slice(

      0,

      count

    )

  );

}

 

 

function bottomAverage(

  values: number[],

  count: number

): number {

  return average(

    [

      ...values,

    ]

      .sort(

        (

          a,

          b

        ) =>

          a - b

      )

      .slice(

        0,

        count

      )

  );

}

 

 

function countRole(

  players: PlayerEra[],

  role: string

): number {

  return players.filter(

    (

      player

    ) =>

      player.roles.includes(

        role

      )

  ).length;

}

 

 

function countAtLeast(

  values: number[],

  threshold: number

): number {

  return values.filter(

    (

      value

    ) =>

      value >=

      threshold

  ).length;

}

 

 

function countBelow(

  values: number[],

  threshold: number

): number {

  return values.filter(

    (

      value

    ) =>

      value <

      threshold

  ).length;

}

 

 

// ==========================================================

// POSITION HELPERS

// ==========================================================

 

function isGuardLike(

  player: PlayerEra

): boolean {

  return [

    "GUARD",

    "GUARD_FORWARD",

  ].includes(

    player.position_family

  );

}

 

 

function isWingLike(

  player: PlayerEra

): boolean {

  return [

    "WING",

    "FORWARD",

    "GUARD_FORWARD",

    "WING_FORWARD",

  ].includes(

    player.position_family

  );

}

 

 

function isBigLike(

  player: PlayerEra

): boolean {

  return [

    "FORWARD_BIG",

    "FORWARD_CENTER",

    "CENTER",

  ].includes(

    player.position_family

  );

}

 

 

// ==========================================================

// TALENT

// ==========================================================

 

function gradeTalent(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.talent

    );

 

  const mean =

    average(

      values

    );

 

  const topThree =

    topAverage(

      values,

      3

    );

 

  const floor =

    Math.min(

      ...values

    );

 

  return clamp(

    mean * 0.55 +

    topThree * 0.30 +

    floor * 0.15

  );

}

 

 

// ==========================================================

// SCORING

// ==========================================================

 

function gradeScoring(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.ratings.scoring

    );

 

  let grade =

    topAverage(

      values,

      2

    ) * 0.50 +

    topAverage(

      values,

      4

    ) * 0.40 +

    Math.min(

      ...values

    ) * 0.10;

 

  if (

    countAtLeast(

      values,

      90

    ) >= 2

  ) {

    grade += 2;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// SHOOTING

// ==========================================================

 

function gradeShooting(

  players: PlayerEra[]

): number {

  const combined =

    players.map(

      (

        player

      ) =>

        (

          player.ratings.shooting *

          0.60

        ) +

        (

          player.tendencies.spacing *

          0.40

        )

    );

 

  let grade =

    average(

      combined

    ) * 0.65 +

    topAverage(

      combined,

      3

    ) * 0.25 +

    Math.min(

      ...combined

    ) * 0.10;

 

  const eliteShooters =

    players.filter(

      (

        player

      ) =>

        player.ratings.shooting >=

          88 &&

        player.tendencies.spacing >=

          82

    ).length;

 

  const badShooters =

    players.filter(

      (

        player

      ) =>

        player.ratings.shooting <

          55 &&

        player.tendencies.spacing <

          55

    ).length;

 

  grade +=

    Math.min(

      eliteShooters,

      3

    ) * 1.5;

 

  if (

    badShooters >= 2

  ) {

    grade -=

      (

        badShooters -

        1

      ) * 6;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// CREATION

// ==========================================================

 

function gradeCreation(

  players: PlayerEra[]

): number {

  const values =

    sortedDescending(

      players.map(

        (

          player

        ) =>

          player.ratings.creation

      )

    );

 

  const first =

    values[0] ?? 50;

 

  const second =

    values[1] ?? 50;

 

  const third =

    values[2] ?? 50;

 

  let grade =

    first * 0.48 +

    second * 0.34 +

    third * 0.18;

 

  const primary =

    countRole(

      players,

      "PRIMARY_CREATOR"

    );

 

  const secondary =

    countRole(

      players,

      "SECONDARY_CREATOR"

    );

 

  if (

    primary === 0

  ) {

    grade -= 14;

  }

 

  if (

    primary >= 1 &&

    secondary >= 1

  ) {

    grade += 3;

  }

 

  if (

    first >= 94 &&

    second >= 88

  ) {

    grade += 2;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// PLAYMAKING

// ==========================================================

 

function gradePlaymaking(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.ratings.playmaking

    );

 

  let grade =

    topAverage(

      values,

      2

    ) * 0.68 +

    average(

      values

    ) * 0.32;

 

  if (

    countRole(

      players,

      "CONNECTOR"

    ) >= 1

  ) {

    grade += 2;

  }

 

  if (

    countAtLeast(

      values,

      85

    ) >= 3

  ) {

    grade += 2;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// SPACING

// ==========================================================

 

function gradeSpacing(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.tendencies.spacing

    );

 

  const strong =

    countAtLeast(

      values,

      75

    );

 

  const elite =

    countAtLeast(

      values,

      88

    );

 

  const weak =

    countBelow(

      values,

      55

    );

 

  const severe =

    countBelow(

      values,

      45

    );

 

  let grade =

    average(

      values

    ) * 0.70 +

    topAverage(

      values,

      3

    ) * 0.20 +

    Math.min(

      ...values

    ) * 0.10;

 

  if (

    strong >= 4

  ) {

    grade += 4;

  } else if (

    strong >= 3

  ) {

    grade += 2;

  }

 

  if (

    elite >= 3

  ) {

    grade += 2;

  }

 

  if (

    weak >= 2

  ) {

    grade -=

      (

        weak -

        1

      ) * 8;

  }

 

  if (

    severe >= 2

  ) {

    grade -= 6;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// POSSESSION COMPATIBILITY V4

// ==========================================================

//

// This replaces the old:

//

//   ball_dominance >= 85

//

// counting system.

//

// We distinguish:

//

//   USAGE

//     How many possessions end with this player.

//

//   CREATION

//     Ability to create offense.

//

//   BALL DOMINANCE

//     How much offensive control the player tends to need.

//

//   OFF-BALL VALUE

//     How useful the player remains without controlling the

//     possession.

//

// A high-usage scorer with excellent off-ball value is NOT

// automatically a possession problem.

//

// ==========================================================

 

interface PlayerPossessionProfile {

  player: PlayerEra;

 

  demand: number;

 

  compatibility: number;

 

  primaryLevel: boolean;

 

  secondaryLevel: boolean;

 

  lowDemand: boolean;

}

 

 

function possessionProfile(

  player: PlayerEra

): PlayerPossessionProfile {

  const ball =

    player.tendencies

      .ball_dominance;

 

  const usage =

    player.tendencies.usage;

 

  const creation =

    player.ratings.creation;

 

  const playmaking =

    player.ratings.playmaking;

 

  const offBall =

    player.ratings.off_ball;

 

  const spacing =

    player.tendencies.spacing;

 

 

  // ========================================================

  // RAW POSSESSION DEMAND

  // ========================================================

  //

  // Ball dominance is the strongest factor.

  //

  // Usage matters, but less.

  //

  // Creation/playmaking matter because elite initiators are

  // generally most valuable when allowed to organize offense.

  //

  // ========================================================

 

  let demand =

    ball * 0.44 +

    usage * 0.22 +

    creation * 0.22 +

    playmaking * 0.12;

 

 

  // ========================================================

  // ROLE SIGNALS

  // ========================================================

 

  if (

    player.roles.includes(

      "PRIMARY_CREATOR"

    )

  ) {

    demand += 5;

  }

 

  if (

    player.roles.includes(

      "SECONDARY_CREATOR"

    )

  ) {

    demand += 1.5;

  }

 

 

  // ========================================================

  // OFF-BALL RELIEF

  // ========================================================

  //

  // Elite off-ball players can coexist with another creator

  // even when they score a lot.

  //

  // ========================================================

 

  const offBallRelief =

    Math.max(

      0,

      offBall - 70

    ) * 0.18;

 

  const spacingRelief =

    Math.max(

      0,

      spacing - 75

    ) * 0.10;

 

  demand -=

    offBallRelief +

    spacingRelief;

 

 

  // ========================================================

  // LOW-DEMAND ROLES

  // ========================================================

 

  if (

    player.roles.includes(

      "ROLE_PLAYER"

    )

  ) {

    demand -= 5;

  }

 

  if (

    player.roles.includes(

      "CONNECTOR"

    ) &&

    !player.roles.includes(

      "PRIMARY_CREATOR"

    )

  ) {

    demand -= 3;

  }

 

  if (

    player.roles.includes(

      "RIM_PROTECTOR"

    ) &&

    ball < 60

  ) {

    demand -= 2;

  }

 

 

  demand =

    clamp(

      demand

    );

 

 

  // ========================================================

  // COMPATIBILITY

  // ========================================================

  //

  // High off-ball + spacing = easier to integrate beside

  // another star.

  //

  // ========================================================

 

  const compatibility =

    clamp(

      offBall * 0.58 +

      spacing * 0.30 +

      (

        100 -

        ball

      ) * 0.12

    );

 

 

  return {

    player,

 

    demand,

 

    compatibility,

 

    primaryLevel:

      demand >= 84,

 

    secondaryLevel:

      demand >= 72,

 

    lowDemand:

      demand < 58,

  };

}

 

 

// ==========================================================

// TEAM POSSESSION PROFILE

// ==========================================================

 

interface PossessionProfile {

  players:

    PlayerPossessionProfile[];

 

  primaryDemandPlayers:

    number;

 

  secondaryDemandPlayers:

    number;

 

  lowDemandPlayers:

    number;

 

  severeConflicts:

    number;

 

  moderateConflicts:

    number;

 

  congestionPenalty:

    number;

 

  compatibilityScore:

    number;

 

  description:

    string | null;

}

 

 

function calculatePossessionProfile(

  players: PlayerEra[]

): PossessionProfile {

  const profiles =

    players

      .map(

        possessionProfile

      )

      .sort(

        (

          a,

          b

        ) =>

          b.demand -

          a.demand

      );

 

  const primary =

    profiles.filter(

      (

        profile

      ) =>

        profile.primaryLevel

    );

 

  const secondary =

    profiles.filter(

      (

        profile

      ) =>

        profile.secondaryLevel

    );

 

  const lowDemand =

    profiles.filter(

      (

        profile

      ) =>

        profile.lowDemand

    );

 

 

  // ========================================================

  // PAIR CONFLICTS

  // ========================================================

 

  let severeConflicts =

    0;

 

  let moderateConflicts =

    0;

 

  let penalty =

    0;

 

  for (

    let i = 0;

    i <

    profiles.length;

    i += 1

  ) {

    for (

      let j =

        i + 1;

      j <

      profiles.length;

      j += 1

    ) {

      const a =

        profiles[i];

 

      const b =

        profiles[j];

 

      const bothPrimary =

        a.demand >= 84 &&

        b.demand >= 84;

 

      const bothHigh =

        a.demand >= 76 &&

        b.demand >= 76;

 

      const poorCompatibility =

        a.compatibility < 72 &&

        b.compatibility < 72;

 

      const decentCompatibility =

        a.compatibility >= 78 ||

        b.compatibility >= 78;

 

 

      // ----------------------------------------------------

      // SEVERE

      // ----------------------------------------------------

 

      if (

        bothPrimary &&

        poorCompatibility

      ) {

        severeConflicts += 1;

 

        penalty += 5;

 

        continue;

      }

 

 

      // ----------------------------------------------------

      // MODERATE

      // ----------------------------------------------------

 

      if (

        bothHigh &&

        !decentCompatibility

      ) {

        moderateConflicts += 1;

 

        penalty += 2;

      }

    }

  }

 

 

  // ========================================================

  // LOW-DEMAND RELIEF

  // ========================================================

  //

  // Players who do not need offensive control create room

  // for stars to coexist.

  //

  // ========================================================

 

  if (

    lowDemand.length >= 1

  ) {

    penalty -= 2;

  }

 

  if (

    lowDemand.length >= 2

  ) {

    penalty -= 2;

  }

 

 

  // ========================================================

  // OFF-BALL RELIEF

  // ========================================================

 

  const excellentOffBall =

    players.filter(

      (

        player

      ) =>

        player.ratings.off_ball >=

        85

    ).length;

 

  if (

    excellentOffBall >= 2

  ) {

    penalty -= 2;

  }

 

 

  penalty =

    Math.max(

      0,

      penalty

    );

 

 

  // ========================================================

  // TEAM COMPATIBILITY SCORE

  // ========================================================

 

  const compatibilityScore =

    clamp(

      average(

        profiles.map(

          (

            profile

          ) =>

            profile.compatibility

        )

      ) -

      penalty * 1.5

    );

 

 

  // ========================================================

  // DESCRIPTION

  // ========================================================

 

  let description:

    string | null =

      null;

 

  if (

    severeConflicts >= 2

  ) {

    description =

      "Multiple possession-dominant creators have limited off-ball compatibility.";

  } else if (

    severeConflicts === 1

  ) {

    description =

      "Two high-control creators may compete for the same offensive possessions.";

  } else if (

    moderateConflicts >= 2

  ) {

    description =

      "The lineup has some overlapping creation responsibilities, though the fit remains manageable.";

  }

 

 

  return {

    players:

      profiles,

 

    primaryDemandPlayers:

      primary.length,

 

    secondaryDemandPlayers:

      secondary.length,

 

    lowDemandPlayers:

      lowDemand.length,

 

    severeConflicts,

 

    moderateConflicts,

 

    congestionPenalty:

      penalty,

 

    compatibilityScore,

 

    description,

  };

}

 

 

// ==========================================================

// DEFENSE

// ==========================================================

 

interface DefenseProfile {

  overall: number;

 

  perimeter: number;

 

  interior: number;

 

  switching: number;

 

  poaCoverage: number;

 

  rimCoverage: number;

 

  weakLinks: number;

}

 

 

function calculateDefenseProfile(

  players: PlayerEra[]

): DefenseProfile {

  const perimeter =

    players.map(

      (

        player

      ) =>

        player.ratings

          .perimeter_defense

    );

 

  const interior =

    players.map(

      (

        player

      ) =>

        player.ratings

          .interior_defense

    );

 

  const switching =

    players.map(

      (

        player

      ) =>

        player.ratings

          .switch_defense

    );

 

  const perimeterGrade =

    topAverage(

      perimeter,

      3

    ) * 0.55 +

    average(

      perimeter

    ) * 0.30 +

    Math.min(

      ...perimeter

    ) * 0.15;

 

  const interiorGrade =

    topAverage(

      interior,

      2

    ) * 0.60 +

    average(

      interior

    ) * 0.30 +

    Math.min(

      ...interior

    ) * 0.10;

 

  const switchGrade =

    topAverage(

      switching,

      3

    ) * 0.55 +

    average(

      switching

    ) * 0.45;

 

  const poaCoverage =

    Math.max(

      countRole(

        players,

        "POINT_OF_ATTACK_DEFENDER"

      ),

      countAtLeast(

        perimeter,

        80

      )

    );

 

  const rimCoverage =

    Math.max(

      countRole(

        players,

        "RIM_PROTECTOR"

      ),

      countAtLeast(

        interior,

        82

      )

    );

 

  const switchRoleCount =

    countRole(

      players,

      "SWITCH_DEFENDER"

    );

 

  const weakLinks =

    players.filter(

      (

        player

      ) =>

        player.ratings

          .perimeter_defense <

          55 &&

        player.ratings

          .interior_defense <

          55 &&

        player.ratings

          .switch_defense <

          55

    ).length;

 

  const eliteAnchors =

    players.filter(

      (

        player

      ) => {

        const perimeterDefense =

          player.ratings

            .perimeter_defense;

 

        const interiorDefense =

          player.ratings

            .interior_defense;

 

        const switchDefense =

          player.ratings

            .switch_defense;

 

        return (

          (

            interiorDefense >= 90 &&

            switchDefense >= 82

          ) ||

          (

            perimeterDefense >= 90 &&

            switchDefense >= 86

          ) ||

          (

            perimeterDefense >= 86 &&

            interiorDefense >= 86 &&

            switchDefense >= 86

          )

        );

      }

    ).length;

 

  let overall =

    perimeterGrade * 0.36 +

    interiorGrade * 0.34 +

    switchGrade * 0.30;

 

  if (

    poaCoverage === 0

  ) {

    overall -= 8;

  } else if (

    poaCoverage >= 2

  ) {

    overall += 2;

  }

 

  if (

    rimCoverage === 0

  ) {

    overall -= 8;

  } else if (

    rimCoverage >= 2

  ) {

    overall += 2;

  }

 

  if (

    switchRoleCount >= 2

  ) {

    overall += 2;

  }

 

  // V4.1: elite anchors can raise a defense's practical

  // floor, but they do not erase genuinely weak defenders.

  if (

    eliteAnchors >= 1 &&

    poaCoverage >= 1 &&

    rimCoverage >= 1

  ) {

    overall += 2.5;

  }

 

  if (

    eliteAnchors >= 2 &&

    weakLinks <= 1

  ) {

    overall += 2.5;

  }

 

  if (

    weakLinks >= 2

  ) {

    overall -=

      (

        weakLinks -

        1

      ) * 5;

  }

 

  return {

    overall:

      clamp(

        overall

      ),

 

    perimeter:

      clamp(

        perimeterGrade

      ),

 

    interior:

      clamp(

        interiorGrade

      ),

 

    switching:

      clamp(

        switchGrade

      ),

 

    poaCoverage,

 

    rimCoverage,

 

    weakLinks,

  };

}

 

 

// ==========================================================

// REBOUNDING

// ==========================================================

 

function gradeRebounding(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.ratings.rebounding

    );

 

  let grade =

    topAverage(

      values,

      2

    ) * 0.58 +

    average(

      values

    ) * 0.42;

 

  const rebounders =

    countRole(

      players,

      "REBOUNDER"

    );

 

  if (

    rebounders >= 2

  ) {

    grade += 3;

  } else if (

    rebounders === 0

  ) {

    grade -= 6;

  }

 

  if (

    countAtLeast(

      values,

      85

    ) >= 2

  ) {

    grade += 2;

  }

 

  return clamp(

    grade

  );

}

 

 

// ==========================================================

// OFF-BALL

// ==========================================================

//

// V4 no longer subtracts points simply because several

// players have high ball-dominance ratings.

//

// Possession conflict is handled by the dedicated possession

// compatibility model.

//

// ==========================================================

 

function gradeOffBall(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.ratings.off_ball

    );

 

  return clamp(

    average(

      values

    ) * 0.70 +

    topAverage(

      values,

      3

    ) * 0.30

  );

}

 

 

// ==========================================================

// DURABILITY

// ==========================================================

 

function gradeDurability(

  players: PlayerEra[]

): number {

  const values =

    players.map(

      (

        player

      ) =>

        player.ratings.durability

    );

 

  return clamp(

    average(

      values

    ) * 0.75 +

    bottomAverage(

      values,

      2

    ) * 0.25

  );

}

 

 

// ==========================================================

// STRUCTURE

// ==========================================================

 

interface StructuralProfile {

  guards: number;

 

  wings: number;

 

  bigs: number;

 

  primaryCreators: number;

 

  secondaryCreators: number;

 

  strongSpacers: number;

 

  weakSpacers: number;

 

  rimProtectors: number;

 

  poaDefenders: number;

 

  switchDefenders: number;

 

  rebounders: number;

 

  connectors: number;

 

  roleFit: number;

 

  penalty: number;

 

  bonuses: number;

 

  issues: string[];

}

 

 

function calculateStructuralProfile(

  players: PlayerEra[],

  spacing: number,

  creation: number,

  playmaking: number,

  defense: DefenseProfile,

  rebounding: number,

  offBall: number,

  possession:

    PossessionProfile

): StructuralProfile {

  const guards =

    players.filter(

      isGuardLike

    ).length;

 

  const wings =

    players.filter(

      isWingLike

    ).length;

 

  const bigs =

    players.filter(

      isBigLike

    ).length;

 

  const primaryCreators =

    countRole(

      players,

      "PRIMARY_CREATOR"

    );

 

  const secondaryCreators =

    countRole(

      players,

      "SECONDARY_CREATOR"

    );

 

  const strongSpacers =

    players.filter(

      (

        player

      ) =>

        player.tendencies.spacing >=

        75

    ).length;

 

  const weakSpacers =

    players.filter(

      (

        player

      ) =>

        player.tendencies.spacing <

        55

    ).length;

 

  const rimProtectors =

    Math.max(

      countRole(

        players,

        "RIM_PROTECTOR"

      ),

      defense.rimCoverage

    );

 

  const poaDefenders =

    Math.max(

      countRole(

        players,

        "POINT_OF_ATTACK_DEFENDER"

      ),

      defense.poaCoverage

    );

 

  const switchDefenders =

    players.filter(

      (

        player

      ) =>

        player.roles.includes(

          "SWITCH_DEFENDER"

        ) ||

        player.ratings

          .switch_defense >= 82

    ).length;

 

  const rebounders =

    countRole(

      players,

      "REBOUNDER"

    );

 

  const connectors =

    countRole(

      players,

      "CONNECTOR"

    );

 

  const issues:

    string[] = [];

 

  let grade =

    72;

 

  let penalty =

    0;

 

  let bonuses =

    0;

 

 

  // ========================================================

  // CREATION

  // ========================================================

 

  if (

    primaryCreators >= 1

  ) {

    grade += 5;

    bonuses += 5;

  } else {

    grade -= 12;

    penalty += 12;

 

    issues.push(

      "No true primary creator."

    );

  }

 

  if (

    secondaryCreators >= 1 ||

    primaryCreators >= 2

  ) {

    grade += 4;

    bonuses += 4;

  } else {

    grade -= 4;

    penalty += 4;

 

    issues.push(

      "The lineup lacks a reliable secondary creator."

    );

  }

 

 

  // ========================================================

  // SPACING

  // ========================================================

 

  if (

    strongSpacers >= 4

  ) {

    grade += 7;

    bonuses += 7;

  } else if (

    strongSpacers >= 3

  ) {

    grade += 4;

    bonuses += 4;

  }

 

  if (

    weakSpacers >= 2

  ) {

    const amount =

      (

        weakSpacers -

        1

      ) * 8;

 

    grade -= amount;

    penalty += amount;

 

    issues.push(

      `${weakSpacers} weak spacers can shrink the half court.`

    );

  }

 

 

  // ========================================================

  // DEFENSE

  // ========================================================

 

  if (

    poaDefenders >= 1

  ) {

    grade += 4;

    bonuses += 4;

  } else {

    grade -= 8;

    penalty += 8;

 

    issues.push(

      "No dependable point-of-attack defensive answer."

    );

  }

 

  if (

    rimProtectors >= 1

  ) {

    grade += 4;

    bonuses += 4;

  } else {

    grade -= 8;

    penalty += 8;

 

    issues.push(

      "No dependable rim-protection anchor."

    );

  }

 

  if (

    switchDefenders >= 2

  ) {

    grade += 4;

    bonuses += 4;

  }

 

 

  // ========================================================

  // REBOUNDING

  // ========================================================

 

  if (

    rebounders >= 2 ||

    rebounding >= 85

  ) {

    grade += 3;

    bonuses += 3;

  }

 

  if (

    rebounding < 65

  ) {

    grade -= 7;

    penalty += 7;

 

    issues.push(

      "The lineup has a meaningful rebounding weakness."

    );

  }

 

 

  // ========================================================

  // CONNECTIVITY

  // ========================================================

 

  if (

    connectors >= 1

  ) {

    grade += 3;

    bonuses += 3;

  }

 

  if (

    offBall >= 82

  ) {

    grade += 3;

    bonuses += 3;

  }

 

 

  // ========================================================

  // POSSESSION COMPATIBILITY

  // ========================================================

 

  if (

    possession

      .congestionPenalty >

    0

  ) {

    grade -=

      possession

        .congestionPenalty;

 

    penalty +=

      possession

        .congestionPenalty;

  }

 

  if (

    possession

      .compatibilityScore >=

    82

  ) {

    grade += 3;

    bonuses += 3;

  }

 

  if (

    possession.description &&

    possession

      .severeConflicts >

      0

  ) {

    issues.push(

      possession.description

    );

  }

 

 

  // ========================================================

  // POSITION BALANCE

  // ========================================================

 

  if (

    guards === 0

  ) {

    grade -= 5;

    penalty += 5;

 

    issues.push(

      "The lineup lacks a natural guard-sized perimeter organizer."

    );

  }

 

  if (

    bigs === 0

  ) {

    grade -= 8;

    penalty += 8;

 

    issues.push(

      "The lineup lacks a true frontcourt-sized player."

    );

  }

 

  if (

    guards >= 4 &&

    bigs === 0

  ) {

    grade -= 10;

    penalty += 10;

 

    issues.push(

      "The lineup is severely undersized."

    );

  }

 

  if (

    bigs >= 4 &&

    strongSpacers < 3

  ) {

    grade -= 10;

    penalty += 10;

 

    issues.push(

      "The lineup is too frontcourt-heavy without enough spacing."

    );

  }

 

 

  // ========================================================

  // CATEGORY SAFEGUARDS

  // ========================================================

 

  if (

    spacing < 65

  ) {

    grade -= 6;

    penalty += 6;

  }

 

  if (

    creation < 70

  ) {

    grade -= 7;

    penalty += 7;

  }

 

  if (

    playmaking < 65

  ) {

    grade -= 5;

    penalty += 5;

  }

 

  if (

    defense.overall < 70

  ) {

    grade -= 7;

    penalty += 7;

  }

 

 

  return {

    guards,

 

    wings,

 

    bigs,

 

    primaryCreators,

 

    secondaryCreators,

 

    strongSpacers,

 

    weakSpacers,

 

    rimProtectors,

 

    poaDefenders,

 

    switchDefenders,

 

    rebounders,

 

    connectors,

 

    roleFit:

      clamp(

        grade

      ),

 

    penalty,

 

    bonuses,

 

    issues,

  };

}

 

 

// ==========================================================

// INTERNAL EVALUATION

// ==========================================================

 

interface InternalEvaluation {

  grades:

    CategoryGrades;

 

  defense:

    DefenseProfile;

 

  structure:

    StructuralProfile;

 

  possession:

    PossessionProfile;

}

 

 

function calculateGrades(

  players: PlayerEra[]

): InternalEvaluation {

  const talent =

    gradeTalent(

      players

    );

 

  const scoring =

    gradeScoring(

      players

    );

 

  const shooting =

    gradeShooting(

      players

    );

 

  const creation =

    gradeCreation(

      players

    );

 

  const playmaking =

    gradePlaymaking(

      players

    );

 

  const spacing =

    gradeSpacing(

      players

    );

 

  const defense =

    calculateDefenseProfile(

      players

    );

 

  const rebounding =

    gradeRebounding(

      players

    );

 

  const offBall =

    gradeOffBall(

      players

    );

 

  const durability =

    gradeDurability(

      players

    );

 

  const possession =

    calculatePossessionProfile(

      players

    );

 

  const structure =

    calculateStructuralProfile(

      players,

      spacing,

      creation,

      playmaking,

      defense,

      rebounding,

      offBall,

      possession

    );

 

  return {

    grades: {

      talent:

        round(

          talent

        ),

 

      scoring:

        round(

          scoring

        ),

 

      shooting:

        round(

          shooting

        ),

 

      creation:

        round(

          creation

        ),

 

      playmaking:

        round(

          playmaking

        ),

 

      spacing:

        round(

          spacing

        ),

 

      defense:

        round(

          defense.overall

        ),

 

      rebounding:

        round(

          rebounding

        ),

 

      off_ball:

        round(

          offBall

        ),

 

      durability:

        round(

          durability

        ),

 

      role_fit:

        round(

          structure.roleFit

        ),

    },

 

    defense,

 

    structure,

 

    possession,

  };

}

 

 

// ==========================================================

// OVERALL

// ==========================================================

 

function calculateOverall(

  grades: CategoryGrades,

  defense: DefenseProfile

): number {

  const offense =

    grades.scoring *

      0.18 +

    grades.shooting *

      0.12 +

    grades.creation *

      0.20 +

    grades.playmaking *

      0.13 +

    grades.spacing *

      0.17 +

    grades.off_ball *

      0.08 +

    grades.role_fit *

      0.12;

 

  const defenseQuality =

    defense.perimeter *

      0.29 +

    defense.interior *

      0.29 +

    defense.switching *

      0.22 +

    grades.rebounding *

      0.20;

 

  return clamp(

    grades.talent *

      0.24 +

    offense *

      0.34 +

    defenseQuality *

      0.27 +

    grades.durability *

      0.07 +

    grades.role_fit *

      0.08

  );

}

 

 

// ==========================================================

// 82-0 GATE

// ==========================================================

 

function qualifiesForPerfectSeason(

  grades: CategoryGrades,

  defense: DefenseProfile,

  structure:

    StructuralProfile,

  possession:

    PossessionProfile

): boolean {

  const coreGrades = [

    grades.talent,

    grades.scoring,

    grades.creation,

    grades.playmaking,

    grades.spacing,

    grades.defense,

    grades.rebounding,

    grades.off_ball,

    grades.role_fit,

  ];

 

  const weakCore =

    coreGrades.filter(

      (

        value

      ) =>

        value < 82

    ).length;

 

  const eliteCore =

    coreGrades.filter(

      (

        value

      ) =>

        value >= 90

    ).length;

 

  return (

    grades.talent >= 92 &&

 

    grades.scoring >= 92 &&

 

    grades.creation >= 94 &&

 

    grades.playmaking >= 84 &&

 

    grades.spacing >= 84 &&

 

    grades.shooting >= 82 &&

 

    grades.off_ball >= 80 &&

 

    structure.primaryCreators >=

      1 &&

 

    (

      structure

        .secondaryCreators >=

        1 ||

      structure

        .primaryCreators >=

        2

    ) &&

 

    structure.strongSpacers >=

      3 &&

 

    structure.weakSpacers <=

      1 &&

 

    possession

      .severeConflicts ===

      0 &&

 

    possession

      .congestionPenalty <=

      4 &&

 

    possession

      .compatibilityScore >=

      76 &&

 

    grades.defense >= 86 &&

 

    defense.perimeter >= 80 &&

 

    defense.interior >= 82 &&

 

    defense.switching >= 80 &&

 

    defense.poaCoverage >= 1 &&

 

    defense.rimCoverage >= 1 &&

 

    defense.weakLinks <= 1 &&

 

    grades.rebounding >= 80 &&

 

    grades.durability >= 76 &&

 

    grades.role_fit >= 90 &&

 

    structure.penalty <= 8 &&

 

    weakCore === 0 &&

 

    eliteCore >= 5

  );

}

 

 

// ==========================================================

// WINS

// ==========================================================

 

function calculateWins(

  overall: number,

  grades: CategoryGrades,

  defense: DefenseProfile,

  structure:

    StructuralProfile,

  possession:

    PossessionProfile

): number {

  let wins =

    41 +

    (

      overall -

      50

    ) * 0.80;

 

  const eliteCategories =

    Object.values(

      grades

    ).filter(

      (

        grade

      ) =>

        grade >= 90

    ).length;

 

  const greatCategories =

    Object.values(

      grades

    ).filter(

      (

        grade

      ) =>

        grade >= 85

    ).length;

 

  const weakCategories =

    Object.values(

      grades

    ).filter(

      (

        grade

      ) =>

        grade < 65

    ).length;

 

  wins +=

    eliteCategories *

    0.45;

 

  wins +=

    greatCategories *

    0.18;

 

  wins -=

    weakCategories *

    1.75;

 

 

  // ========================================================

  // V4.1 UPPER-END SEPARATION

  // ========================================================

  //

  // The base curve remains unchanged for ordinary teams.

  // Extra wins are earned only by lineups that already have

  // exceptional overall quality and broad category strength.

  //

  // ========================================================

 

  if (

    overall >= 84 &&

    greatCategories >= 6

  ) {

    wins +=

      (

        overall -

        83

      ) * 0.55;

  }

 

  if (

    overall >= 88 &&

    eliteCategories >= 4 &&

    greatCategories >= 8

  ) {

    wins += 2;

  }

 

  if (

    overall >= 91 &&

    eliteCategories >= 5 &&

    greatCategories >= 9

  ) {

    wins += 1.5;

  }

 

 

  // ========================================================

  // TWO-WAY COMPLETENESS

  // ========================================================

 

  if (

    grades.talent >= 92 &&

    grades.creation >= 88 &&

    grades.spacing >= 82 &&

    grades.defense >= 86 &&

    grades.role_fit >= 84

  ) {

    wins += 1.5;

  }

 

  if (

    grades.talent >= 95 &&

    grades.creation >= 92 &&

    grades.defense >= 90 &&

    grades.rebounding >= 82 &&

    grades.role_fit >= 88

  ) {

    wins += 1.5;

  }

 

 

  // ========================================================

  // POSSESSION CONGESTION

  // ========================================================

 

  wins -=

    possession

      .congestionPenalty *

    0.20;

 

 

  // ========================================================

  // STRUCTURAL WEAKNESSES

  // ========================================================

 

  if (

    structure.weakSpacers >= 3

  ) {

    wins -= 3;

  } else if (

    structure.weakSpacers === 2

  ) {

    wins -= 1.5;

  }

 

  if (

    defense.poaCoverage === 0

  ) {

    wins -= 2;

  }

 

  if (

    defense.rimCoverage === 0

  ) {

    wins -= 2;

  }

 

  if (

    defense.weakLinks >= 2

  ) {

    wins -=

      defense.weakLinks *

      0.75;

  }

 

  if (

    grades.rebounding < 65

  ) {

    wins -= 2;

  }

 

  if (

    grades.durability < 65

  ) {

    wins -= 2;

  }

 

 

  // ========================================================

  // PERFECT SEASON

  // ========================================================

 

 if (
  qualifiesForPerfectSeason(
    grades,
    defense,
    structure,
    possession
  )
) {
  return 82;
}


// ========================================================
// STRICT ELITE RECORD MAPPING
// ========================================================
//
// 82-0 remains exclusive to the perfect-season gate.
//
// Non-perfect elite teams are deliberately compressed so
// 81-1 represents an exceptionally rare near-perfect team.
//
// ========================================================

if (
  wins >= 87
) {
  return 81;
}


if (
  wins >= 85
) {
  return 80;
}


if (
  wins >= 79
) {
  return 79;
}


return Math.round(
  clamp(
    wins,
    15,
    78
  )
);
}

 

// ==========================================================

// CATEGORY HELPERS

// ==========================================================

 

function weakestCategory(

  grades: CategoryGrades

): [

  keyof CategoryGrades,

  number,

] {

  return (

    Object.entries(

      grades

    ) as [

      keyof CategoryGrades,

      number,

    ][]

  ).sort(

    (

      a,

      b

    ) =>

      a[1] -

      b[1]

  )[0];

}

 

 

function strongestCategories(

  grades: CategoryGrades

): string[] {

  return (

    Object.entries(

      grades

    ) as [

      keyof CategoryGrades,

      number,

    ][]

  )

    .sort(

      (

        a,

        b

      ) =>

        b[1] -

        a[1]

    )

    .slice(

      0,

      3

    )

    .map(

      (

        [

          name,

        ]

      ) =>

        name.replaceAll(

          "_",

          " "

        )

    );

}

 

 

// ==========================================================

// ARCHETYPE

// ==========================================================

 

function determineArchetype(

  grades: CategoryGrades,

  defense: DefenseProfile,

  possession:

    PossessionProfile

): string {

  if (

    grades.talent >= 94 &&

    grades.role_fit < 75

  ) {

    return (

      "Superteam With Fit Problems"

    );

  }

 

  if (

    possession

      .severeConflicts >=

    2

  ) {

    return (

      "Possession-Heavy Superteam"

    );

  }

 

  if (

    grades.spacing >= 88 &&

    grades.creation >= 88 &&

    grades.shooting >= 85

  ) {

    return (

      "Five-Out Offensive Machine"

    );

  }

 

  if (

    grades.defense >= 90 &&

    grades.rebounding >= 85 &&

    defense.rimCoverage >= 1

  ) {

    return (

      "Defensive Juggernaut"

    );

  }

 

  if (

    grades.talent >= 92 &&

    grades.defense >= 85 &&

    grades.creation >= 85 &&

    grades.role_fit >= 85

  ) {

    return (

      "Two-Way Superteam"

    );

  }

 

  if (

    grades.creation >= 92

  ) {

    return (

      "Elite Creation Engine"

    );

  }

 

  return (

    "Balanced Contender"

  );

}

 

 

// ==========================================================

// FILM ROOM

// ==========================================================

 

function filmRoom(

  grades: CategoryGrades,

  wins: number,

  defense: DefenseProfile,

  structure:

    StructuralProfile,

  possession:

    PossessionProfile

): FilmRoom {

  const [

    weakest,

    weakestScore,

  ] =

    weakestCategory(

      grades

    );

 

  const strongest =

    strongestCategories(

      grades

    );

 

  const strengths:

    string[] = [

      `Your strongest areas are ${strongest.join(

        ", "

      )}.`,

    ];

 

 

  // ========================================================

  // STRENGTHS

  // ========================================================

 

  if (

    grades.talent >= 94

  ) {

    strengths.push(

      "The lineup has historically elite individual talent."

    );

  } else if (

    grades.talent >= 90

  ) {

    strengths.push(

      "The lineup has championship-level raw talent."

    );

  }

 

  if (

    grades.creation >= 88

  ) {

    strengths.push(

      "Multiple players can generate offense when the first action breaks down."

    );

  }

 

  if (

    grades.spacing >= 86

  ) {

    strengths.push(

      "The lineup creates enough spacing to make help defense expensive."

    );

  }

 

  if (

    grades.defense >= 88 &&

    defense.rimCoverage >= 1 &&

    defense.poaCoverage >= 1

  ) {

    strengths.push(

      "The defense has both perimeter resistance and interior protection."

    );

  }

 

  if (

    defense.switching >= 86

  ) {

    strengths.push(

      "The lineup has enough switchability to survive matchup hunting."

    );

  }

 

  if (

    grades.rebounding >= 85

  ) {

    strengths.push(

      "Strong rebounding helps end possessions and protects the lineup across an 82-game season."

    );

  }

 

  if (

    grades.role_fit >= 90

  ) {

    strengths.push(

      "The five players complement one another unusually well for a superstar lineup."

    );

  }

 

  if (

    possession

      .compatibilityScore >=

      82 &&

    possession

      .severeConflicts ===

      0

  ) {

    strengths.push(

      "The lineup has a clear enough possession hierarchy for its stars to coexist."

    );

  }

 

 

  // ========================================================

  // WEAKNESSES

  // ========================================================

 

  const weaknesses:

    string[] = [];

 

 

  // --------------------------------------------------------

  // ACTUAL LOWEST CATEGORY FIRST

  // --------------------------------------------------------

 

  if (

    grades.spacing < 82

  ) {

    weaknesses.push(

      "The half-court spacing is good but not historically overwhelming, allowing elite defenses to help more aggressively."

    );

  }

 

  if (

    grades.defense < 84

  ) {

    weaknesses.push(

      "The defense has enough talent to be strong, but its five-man coverage is not completely matchup-proof."

    );

  }

 

  if (

    grades.shooting < 80

  ) {

    weaknesses.push(

      "The lineup does not have enough elite shooting to punish every defensive coverage."

    );

  }

 

  if (

    grades.rebounding < 72

  ) {

    weaknesses.push(

      "Rebounding can create extra possessions for elite opponents."

    );

  }

 

 

  // --------------------------------------------------------

  // STRUCTURAL ISSUES

  // --------------------------------------------------------

 

  for (

    const issue

    of structure.issues

  ) {

    if (

      !weaknesses.includes(

        issue

      )

    ) {

      weaknesses.push(

        issue

      );

    }

  }

 

 

  // --------------------------------------------------------

  // POSSESSION ISSUE ONLY WHEN REAL

  // --------------------------------------------------------

 

  if (

    possession.description &&

    possession

      .severeConflicts >

      0

  ) {

    if (

      !weaknesses.includes(

        possession.description

      )

    ) {

      weaknesses.push(

        possession.description

      );

    }

  }

 

 

  if (

    weaknesses.length === 0 &&

    wins < 82

  ) {

    weaknesses.push(

      `${weakest.replaceAll(

        "_",

        " "

      )} is the lineup's clearest relative weakness.`

    );

  }

 

 

  const uniqueWeaknesses =

    [

      ...new Set(

        weaknesses

      ),

    ].slice(

      0,

      4

    );

 

 

  // ========================================================

  // IMPROVEMENT

  // ========================================================

 

  const categoryAdvice:

    Record<

      keyof CategoryGrades,

      string

    > = {

    talent:

      "Upgrade the weakest individual player without sacrificing lineup balance.",

 

    scoring:

      "Add another efficient scorer who can punish elite defenses without monopolizing possessions.",

 

    shooting:

      "Add another elite perimeter shooter without sacrificing defense.",

 

    creation:

      "Add another high-level creator who can generate offense late in the clock.",

 

    playmaking:

      "Add a connective passer or secondary initiator to keep the offense flowing.",

 

    spacing:

      "Replace the weakest spacer with a player defenses must respect away from the ball.",

 

    defense:

      "Add a defender who addresses the lineup's weakest defensive layer without damaging the offense.",

 

    rebounding:

      "Add a stronger rebounder without destroying spacing or switchability.",

 

    off_ball:

      "Add a star who creates more value without controlling the possession.",

 

    durability:

      "Use a more durable high-minute player to improve regular-season stability.",

 

    role_fit:

      "Replace the least compatible player with a complementary two-way option.",

  };

 

 

  let bestImprovement =

    categoryAdvice[

      weakest

    ];

 

 

  // Possession fit only overrides the category diagnosis when

  // the conflict is actually severe.

 

  if (

    possession

      .severeConflicts >=

      2

  ) {

    bestImprovement =

      "Replace one possession-dominant creator with an elite off-ball or two-way player.";

  } else if (

    structure

      .weakSpacers >=

      2

  ) {

    bestImprovement =

      "Replace one weak spacer with a high-level shooter or off-ball scoring threat.";

  } else if (

    defense

      .poaCoverage ===

      0

  ) {

    bestImprovement =

      "Add a true point-of-attack defender who can handle elite perimeter creators.";

  } else if (

    defense

      .rimCoverage ===

      0

  ) {

    bestImprovement =

      "Add a legitimate rim protector without sacrificing too much spacing.";

  }

 

 

  // ========================================================

  // WHY NOT 82-0

  // ========================================================

 

  let whyNot:

    string;

 

  if (

    wins === 82

  ) {

    whyNot =

      "There is no obvious structural weakness. The lineup combines overwhelming talent with elite creation, sufficient spacing, layered defense, rebounding, and unusually clean role fit.";

  } else if (

    possession

      .severeConflicts >=

      2 &&

    possession.description

  ) {

    whyNot =

      `${possession.description} An undefeated season leaves almost no room for a repeatable offensive-fit problem.`;

  } else if (

    grades.spacing <

      grades.defense &&

    grades.spacing <=

      weakestScore + 3

  ) {

    whyNot =

      `The clearest obstacle is spacing (${grades.spacing}/100). Against elite defenses, even a historically talented roster can lose games when the floor compresses and driving lanes become easier to help on.`;

  } else if (

    grades.defense <=

      weakestScore + 3

  ) {

    whyNot =

      `The clearest obstacle is defense (${grades.defense}/100). Going undefeated requires a lineup with almost no matchup opponents can repeatedly target.`;

  } else {

    whyNot =

      `The biggest obstacle is ${weakest.replaceAll(

        "_",

        " "

      )} (${weakestScore}/100). An 82-0 team needs overwhelming talent and almost no exploitable weakness across an entire season.`;

  }

 

 

  const archetype =

    determineArchetype(

      grades,

      defense,

      possession

    );

 

 

  return {

    headline:

      wins === 82

        ? "You built the impossible."

        : wins >= 80

        ? "Nearly untouchable."

        : wins >= 76

        ? "Historically dominant."

        : wins >= 70

        ? "Championship monster."

        : wins >= 60

        ? "Elite contender."

        : wins >= 50

        ? "Dangerous, but flawed."

        : "The pieces don't fit yet.",

 

    summary:

      `This lineup projects to ${wins}-${82 - wins}. It combines ${strongest.join(

        ", "

      )}, while Possession Atlas evaluates both individual greatness and five-man compatibility.`,

 

    strengths:

      strengths.slice(

        0,

        5

      ),

 

    weaknesses:

      uniqueWeaknesses,

 

    why_not_82_0:

      whyNot,

 

    best_improvement:

      bestImprovement,

 

    archetype,

  };

}

 

 

// ==========================================================

// FINAL EVALUATION

// ==========================================================

 

export function evaluateLineup(

  players: PlayerEra[]

): LineupEvaluation {

  if (

    players.length !== 5

  ) {

    throw new Error(

      "LINEUP_MUST_CONTAIN_FIVE_PLAYERS"

    );

  }

 

 

  // ========================================================

  // REAL PLAYER DUPLICATE SAFEGUARD

  // ========================================================

 

  const uniquePlayers =

    new Set(

      players.map(

        (

          player

        ) =>

          player.player_id

      )

    );

 

  if (

    uniquePlayers.size !== 5

  ) {

    throw new Error(

      "DUPLICATE_PLAYER_NOT_ALLOWED"

    );

  }

 

 

  // ========================================================

  // GRADES

  // ========================================================

 

  const internal =

    calculateGrades(

      players

    );

 

  const {

    grades,

    defense,

    structure,

    possession,

  } =

    internal;

 

 

  // ========================================================

  // OVERALL

  // ========================================================

 

  const overall =

    round(

      calculateOverall(

        grades,

        defense

      )

    );

 

 

  // ========================================================

  // WINS

  // ========================================================

 

  const wins =

    calculateWins(

      overall,

      grades,

      defense,

      structure,

      possession

    );

 

  const losses =

    82 -

    wins;

 

 

  // ========================================================

  // RESPONSE

  // ========================================================

 

  return {

    wins,

 

    losses,

 

    record:

      `${wins}-${losses}`,

 

    overall_score:

      overall,

 

    grades,

 

    players:

      players.map(

        (

          player

        ) => ({

          id:

            player.id,

 

          name:

            player.name,

 

          team_abbrev:

            player.team_abbrev,

 

          team_name:

            player.team_name,

 

          decade:

            player.decade,

 

          peak_season:

            player.peak_season,

 

          roles:

            player.roles,

        })

      ),

 

    film_room:

      filmRoom(

        grades,

        wins,

        defense,

        structure,

        possession

      ),

 

    perfect_season:

      wins === 82,

  };
}
