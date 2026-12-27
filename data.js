'use strict';
// Exercises to pick from, the muscles they train, and ready-made weeks to start with.
const Lib = (() => {
  const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs', 'Forearms'];
  const BL = 'Barbell lower (2.5 kg per side)', BU = 'Barbell upper (1.25 kg per side)', DB = 'Dumbbell (next DB up)', D1 = 'Dumbbell',
    CA = 'Cable stack', MA = 'Machine stack', PL = 'Plate-loaded machine', SM = 'Smith machine', KB = 'Kettlebell', BW = 'Bodyweight';
  // name | main muscle | also | equipment | tier
  const EX = [
    ['Barbell Squat', 'Quads', 'Glutes', BL, 'T1'], ['Front Squat', 'Quads', 'Glutes', BL, 'T1'], ['Zercher Squat', 'Quads', 'Glutes', BL, 'T2'], ['Hack Squat', 'Quads', 'Glutes', PL, 'T2'],
    ['Leg Press', 'Quads', 'Glutes', PL, 'T2'], ['Bulgarian Split Squat', 'Quads', 'Glutes', DB, 'T2'], ['Walking Lunge', 'Quads', 'Glutes', DB, 'T3'], ['Goblet Squat', 'Quads', 'Glutes', KB, 'T3'],
    ['Leg Extension', 'Quads', '', MA, 'T3'], ['Smith Machine Squat', 'Quads', 'Glutes', SM, 'T2'],
    ['Deadlift', 'Back', 'Hamstrings', BL, 'T1'], ['Sumo Deadlift', 'Glutes', 'Back', BL, 'T1'], ['Trap Bar Deadlift', 'Quads', 'Back', BL, 'T1'], ['Romanian Deadlift', 'Hamstrings', 'Glutes', BL, 'T2'],
    ['Dumbbell Romanian Deadlift', 'Hamstrings', 'Glutes', DB, 'T2'], ['Good Morning', 'Hamstrings', 'Glutes', BL, 'T2'], ['Seated Leg Curl', 'Hamstrings', '', MA, 'T3'], ['Lying Leg Curl', 'Hamstrings', '', MA, 'T3'],
    ['Hip Thrust', 'Glutes', 'Hamstrings', BL, 'T2'], ['Glute Bridge', 'Glutes', 'Hamstrings', BL, 'T3'], ['Hip Abduction', 'Glutes', '', MA, 'T3'], ['Back Extension', 'Hamstrings', 'Glutes', BW, 'T3'],
    ['Standing Calf Raise', 'Calves', '', MA, 'T3'], ['Seated Calf Raise', 'Calves', '', PL, 'T3'],
    ['Bench Press', 'Chest', 'Triceps', BU, 'T1'], ['Incline Bench Press', 'Chest', 'Shoulders', BU, 'T1'], ['Close-Grip Bench Press', 'Triceps', 'Chest', BU, 'T2'], ['Dumbbell Bench Press', 'Chest', 'Triceps', DB, 'T2'],
    ['Incline Dumbbell Press', 'Chest', 'Shoulders', DB, 'T2'], ['Machine Chest Press', 'Chest', 'Triceps', MA, 'T2'], ['Cable Fly', 'Chest', '', CA, 'T3'], ['Pec Deck', 'Chest', '', MA, 'T3'], ['Dip', 'Chest', 'Triceps', BW, 'T2'], ['Push-up', 'Chest', 'Triceps', BW, 'T3'],
    ['Overhead Press', 'Shoulders', 'Triceps', BU, 'T1'], ['Dumbbell Shoulder Press', 'Shoulders', 'Triceps', DB, 'T2'], ['Machine Shoulder Press', 'Shoulders', 'Triceps', MA, 'T2'], ['Lateral Raise', 'Shoulders', '', D1, 'T3'],
    ['Cable Lateral Raise', 'Shoulders', '', CA, 'T3'], ['Reverse Pec Deck', 'Shoulders', 'Back', MA, 'T3'], ['Face Pull', 'Shoulders', 'Back', CA, 'T3'], ['Upright Row', 'Shoulders', 'Back', BU, 'T3'],
    ['Pull-up', 'Back', 'Biceps', BW, 'T2'], ['Chin-up', 'Back', 'Biceps', BW, 'T2'], ['Lat Pulldown', 'Back', 'Biceps', CA, 'T2'], ['Barbell Row', 'Back', 'Biceps', BU, 'T2'], ['Dumbbell Row', 'Back', 'Biceps', DB, 'T2'],
    ['Seated Cable Row', 'Back', 'Biceps', CA, 'T2'], ['Chest-Supported Row', 'Back', 'Biceps', MA, 'T2'], ['T-Bar Row', 'Back', 'Biceps', PL, 'T2'], ['Straight-Arm Pulldown', 'Back', '', CA, 'T3'], ['Shrug', 'Back', 'Forearms', DB, 'T3'],
    ['Bicep Curl', 'Biceps', 'Forearms', D1, 'T3'], ['Barbell Curl', 'Biceps', 'Forearms', BU, 'T3'], ['Hammer Curl', 'Biceps', 'Forearms', D1, 'T3'], ['Incline Curl', 'Biceps', '', D1, 'T3'], ['Preacher Curl', 'Biceps', '', MA, 'T3'], ['Cable Curl', 'Biceps', 'Forearms', CA, 'T3'],
    ['Tricep Pushdown', 'Triceps', '', CA, 'T3'], ['Overhead Tricep Extension', 'Triceps', '', CA, 'T3'], ['Skull Crusher', 'Triceps', '', BU, 'T3'],
    ['Wrist Curl', 'Forearms', '', D1, 'T3'], ['Farmer\'s Walk', 'Forearms', 'Back', DB, 'T3'],
    ['Cable Crunch', 'Abs', '', CA, 'T3'], ['Hanging Leg Raise', 'Abs', '', BW, 'T3'], ['Ab Wheel', 'Abs', '', BW, 'T3'], ['Sit-up', 'Abs', '', BW, 'T3']
  ].map(x => ({name: x[0], muscle: x[1], also: x[2], equip: x[3], tier: x[4]}));
  const byName = {};
  EX.forEach(x => { byName[x.name.toLowerCase()] = x; });
  // For names that are not in the list: the first rule that fits. "Leg curl" must come before "curl".
  const RULES = [[/leg curl|hamstring|romanian|\brdl\b|good ?morning|stiff/, 'Hamstrings', 'Glutes'], [/calf|calves/, 'Calves', ''], [/wrist|grip trainer|farmer/, 'Forearms', ''],
    [/hip thrust|glute|abduct|kickback.*(leg|glute)|sumo/, 'Glutes', 'Hamstrings'], [/deadlift/, 'Back', 'Hamstrings'], [/squat|leg press|lunge|leg ext|split|step.?up|\bquad/, 'Quads', 'Glutes'],
    [/tricep|push ?down|skull|close.?grip bench|kickback/, 'Triceps', ''], [/lateral raise|rear delt|reverse (pec|fly)|face pull|front raise|upright|\bdelt/, 'Shoulders', ''],
    [/overhead press|shoulder|military|\bohp\b|arnold/, 'Shoulders', 'Triceps'], [/\brow\b|rows\b|pull.?(up|down|over)|chin.?up|\blat\b|shrug|\bback\b/, 'Back', 'Biceps'], [/curl|bicep/, 'Biceps', 'Forearms'],
    [/bench|chest|\bfly|\bpec|push.?up|\bdips?\b|press/, 'Chest', 'Triceps'], [/crunch|\bab\b|abs|plank|sit.?up|leg raise|core/, 'Abs', '']];
  function muscles(name) {
    const n = String(name || '').toLowerCase().replace(/\(.*?\)/g, ' ').trim(), x = byName[n];
    if (x) return [x.muscle, x.also];
    const r = RULES.find(q => q[0].test(n));
    return r ? [r[1], r[2]] : ['', ''];
  }

  const TEMPLATES = [
    {id: 'full', name: 'Full body, 3 days', sub: 'Every muscle three times a week. Good when time is short.', program: ADAPT, days: [
      ['Barbell Squat', 'Bench Press', 'Lat Pulldown', 'Lateral Raise'], ['Deadlift', 'Overhead Press', 'Seated Cable Row', 'Tricep Pushdown'], ['Bench Press', 'Barbell Squat', 'Lat Pulldown', 'Bicep Curl']]},
    {id: 'ul', name: 'Upper and lower, 4 days', sub: 'Two upper-body days and two lower-body days.', program: ADAPT, days: [
      ['Bench Press', 'Barbell Row', 'Dumbbell Shoulder Press', 'Bicep Curl', 'Tricep Pushdown'], ['Barbell Squat', 'Romanian Deadlift', 'Leg Extension', 'Standing Calf Raise'],
      ['Incline Dumbbell Press', 'Lat Pulldown', 'Lateral Raise', 'Hammer Curl', 'Overhead Tricep Extension'], ['Leg Press', 'Hip Thrust', 'Seated Leg Curl', 'Cable Crunch']]},
    {id: 'ppl', name: 'Push, pull, legs, 6 days', sub: 'Each of the three twice a week.', program: ADAPT, days: [
      ['Bench Press', 'Dumbbell Shoulder Press', 'Lateral Raise', 'Tricep Pushdown'], ['Barbell Row', 'Lat Pulldown', 'Face Pull', 'Bicep Curl'], ['Barbell Squat', 'Romanian Deadlift', 'Leg Extension', 'Standing Calf Raise'],
      ['Incline Dumbbell Press', 'Machine Shoulder Press', 'Cable Fly', 'Overhead Tricep Extension'], ['Pull-up', 'Seated Cable Row', 'Reverse Pec Deck', 'Hammer Curl'], ['Leg Press', 'Hip Thrust', 'Seated Leg Curl', 'Seated Calf Raise']]},
    {id: 'two', name: 'Two days a week', sub: 'For busy weeks. Everything important in two workouts.', program: ADAPT, days: [
      ['Barbell Squat', 'Bench Press', 'Lat Pulldown', 'Seated Leg Curl', 'Lateral Raise', 'Tricep Pushdown'], ['Romanian Deadlift', 'Overhead Press', 'Seated Cable Row', 'Leg Extension', 'Incline Dumbbell Press', 'Bicep Curl']]},
    {id: 'arms', name: 'Arms and shoulders first, 4 days', sub: 'Extra sets for arms and shoulders, enough for the rest.', program: ADAPT, days: [
      ['Barbell Curl', 'Close-Grip Bench Press', 'Incline Curl', 'Overhead Tricep Extension', 'Lateral Raise'], ['Leg Press', 'Seated Leg Curl', 'Leg Extension', 'Standing Calf Raise', 'Cable Crunch'],
      ['Dumbbell Shoulder Press', 'Preacher Curl', 'Tricep Pushdown', 'Cable Lateral Raise', 'Reverse Pec Deck'], ['Bench Press', 'Lat Pulldown', 'Seated Cable Row', 'Hammer Curl', 'Skull Crusher']]},
    {id: 'split', name: 'One part a day, 5 days', sub: 'Chest, back, legs, shoulders and arms.', program: ADAPT, days: [
      ['Bench Press', 'Incline Dumbbell Press', 'Cable Fly', 'Dip'], ['Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Face Pull'], ['Barbell Squat', 'Romanian Deadlift', 'Leg Press', 'Seated Leg Curl', 'Standing Calf Raise'],
      ['Overhead Press', 'Lateral Raise', 'Reverse Pec Deck', 'Shrug'], ['Barbell Curl', 'Skull Crusher', 'Hammer Curl', 'Tricep Pushdown', 'Wrist Curl']]},
    {id: 'machines', name: 'Machines only, 3 days', sub: 'No barbell needed. Easy to learn.', program: ADAPT, days: [
      ['Leg Press', 'Machine Chest Press', 'Lat Pulldown', 'Cable Lateral Raise'], ['Seated Leg Curl', 'Machine Shoulder Press', 'Seated Cable Row', 'Cable Curl', 'Tricep Pushdown'], ['Leg Extension', 'Pec Deck', 'Chest-Supported Row', 'Standing Calf Raise', 'Cable Crunch']]},
    {id: 'home', name: 'Dumbbells at home, 3 days', sub: 'Dumbbells and a pull-up bar.', program: ADAPT, days: [
      ['Bulgarian Split Squat', 'Dumbbell Bench Press', 'Dumbbell Row', 'Lateral Raise'], ['Dumbbell Romanian Deadlift', 'Dumbbell Shoulder Press', 'Pull-up', 'Bicep Curl'], ['Walking Lunge', 'Push-up', 'Chin-up', 'Hammer Curl', 'Sit-up']]},
    {id: 'none', name: 'Empty program', sub: 'Add your own days and exercises.', program: ADAPT, days: []}
  ];
  return {MUSCLES, EX, byName, muscles, TEMPLATES};
})();
