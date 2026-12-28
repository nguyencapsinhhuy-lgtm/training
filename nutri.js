'use strict';
// Everything there is to know about nutrients, energy, scores, measurements and activities. No screen, no storage.
const Nutri = (() => {
  // key, name, unit, part. The order is the order of the numbers in the food lists.
  const LIST = `kcal|Energy|kcal|General;alc|Alcohol|g|General;ash|Ash|g|General;bhb|Beta-hydroxybutyrate|g|General;caff|Caffeine|mg|General;oxal|Oxalate|mg|General;phyt|Phytate|mg|General;water|Water|g|General
carb|Carbs|g|Carbohydrates;fib|Fibre|g|Carbohydrates;fibi|Insoluble fibre|g|Carbohydrates|1;fibs|Soluble fibre|g|Carbohydrates|1;starch|Starch|g|Carbohydrates;sugar|Sugars|g|Carbohydrates;allu|Allulose|g|Carbohydrates|1;fruc|Fructose|g|Carbohydrates|1;gala|Galactose|g|Carbohydrates|1;gluc|Glucose|g|Carbohydrates|1;lact|Lactose|g|Carbohydrates|1;malt|Maltose|g|Carbohydrates|1;sucr|Sucrose|g|Carbohydrates|1;adds|Added sugars|g|Carbohydrates|1;poly|Sugar alcohols|g|Carbohydrates
fat|Fat|g|Fats;mono|Monounsaturated|g|Fats|1;pufa|Polyunsaturated|g|Fats|1;o3|Omega-3|g|Fats|1;ala|ALA|g|Fats|2;dha|DHA|g|Fats|2;epa|EPA|g|Fats|2;o6|Omega-6|g|Fats|1;aa|AA|g|Fats|2;la|LA|g|Fats|2;sat|Saturated|g|Fats|1;trans|Trans fats|g|Fats|1;chol|Cholesterol|mg|Fats;sterol|Phytosterol|mg|Fats
prot|Protein|g|Protein;Ala|Alanine|g|Protein|1;Arg|Arginine|g|Protein|1;Asp|Aspartic acid|g|Protein|1;Cys|Cystine|g|Protein|1;Glu|Glutamic acid|g|Protein|1;Gly|Glycine|g|Protein|1;His|Histidine|g|Protein|1;Hyp|Hydroxyproline|g|Protein|1;Ile|Isoleucine|g|Protein|1;Leu|Leucine|g|Protein|1;Lys|Lysine|g|Protein|1;Met|Methionine|g|Protein|1;Phe|Phenylalanine|g|Protein|1;Pro|Proline|g|Protein|1;Ser|Serine|g|Protein|1;Thr|Threonine|g|Protein|1;Trp|Tryptophan|g|Protein|1;Tyr|Tyrosine|g|Protein|1;Val|Valine|g|Protein|1
b1|B1 (thiamine)|mg|Vitamins;b2|B2 (riboflavin)|mg|Vitamins;b3|B3 (niacin)|mg|Vitamins;b5|B5 (pantothenic acid)|mg|Vitamins;b6|B6 (pyridoxine)|mg|Vitamins;b12|B12 (cobalamin)|µg|Vitamins;biot|Biotin|µg|Vitamins;chol4|Choline|mg|Vitamins;fol|Folate|µg|Vitamins;vita|Vitamin A|µg|Vitamins;acar|Alpha-carotene|µg|Vitamins|1;bcar|Beta-carotene|µg|Vitamins|1;bcry|Beta-cryptoxanthin|µg|Vitamins|1;lutz|Lutein + zeaxanthin|µg|Vitamins|1;lyco|Lycopene|µg|Vitamins|1;retn|Retinol|µg|Vitamins|1;vitc|Vitamin C|mg|Vitamins;vitd|Vitamin D|µg|Vitamins;vite|Vitamin E|mg|Vitamins;btoc|Beta-tocopherol|mg|Vitamins|1;dtoc|Delta-tocopherol|mg|Vitamins|1;gtoc|Gamma-tocopherol|mg|Vitamins|1;vitk|Vitamin K|µg|Vitamins
ca|Calcium|mg|Minerals;cr|Chromium|µg|Minerals;cu|Copper|mg|Minerals;fl|Fluoride|µg|Minerals;io|Iodine|µg|Minerals;fe|Iron|mg|Minerals;mg|Magnesium|mg|Minerals;mn|Manganese|mg|Minerals;mo|Molybdenum|µg|Minerals;p|Phosphorus|mg|Minerals;k|Potassium|mg|Minerals;se|Selenium|µg|Minerals;na|Sodium|mg|Minerals;zn|Zinc|mg|Minerals`
    .split(/[;\n]/).map(x => { const a = x.split('|'); return {k: a[0], n: a[1], u: a[2], g: a[3], in: Number(a[4] || 0)}; });
  const N = LIST.length, AT = {}, BY = {}; LIST.forEach((x, i) => { AT[x.k] = i; BY[x.k] = x; x.i = i; });
  // Worked out from others, not stored: shown in the list all the same.
  const NET = {k: 'net', n: 'Net carbs', u: 'g', g: 'Carbohydrates', in: 0}; BY.net = NET; BY.kj = {k: 'kj', n: 'Energy', u: 'kJ', g: 'General', in: 0};
  const PARTS = ['General', 'Carbohydrates', 'Fats', 'Protein', 'Vitamins', 'Minerals'];

  // ---- numbers of a food: 'a,b,,c' per 100 g. null = not known.
  const parse = t => { const a = new Array(N).fill(null); String(t || '').split(',').forEach((x, i) => { if (x !== '' && i < N) a[i] = Number(x); }); return a; };
  const sh = v => (v === null || v === undefined || Number.isNaN(v) ? '' : v === 0 ? '0' : String(Number(Number(v).toPrecision(4))).replace(/^0\./, '.'));
  const pack = a => a.map(sh).join(',').replace(/,+$/, '');
  const blank = () => ({v: new Array(N).fill(0), w: new Array(N).fill(0), g: 0});
  // Adds grams of a food; w keeps how much of the calories the value is known for.
  function add(t, v, g) {
    const f = g / 100, e = Math.max(1, (v[0] || 0)) * f; t.g += e;
    for (let i = 0; i < N; i++) if (v[i] !== null) { t.v[i] += v[i] * f; t.w[i] += e; }
    return t;
  }
  const net = (v, o) => { const x = v[AT.carb]; if (x === null) return null; return Math.max(0, x - (v[AT.fib] || 0) - (o && o.poly === false ? 0 : v[AT.poly] || 0) - (o && o.allu === false ? 0 : v[AT.allu] || 0) - (o && o.fruc ? v[AT.fruc] || 0 : 0)); };
  const val = (v, k, o) => (k === 'net' ? net(v, o) : k === 'kj' ? v[0] * 4.184 : v[AT[k]]);

  // ---- what an adult needs in a day: the American and Canadian reference intakes
  // [men, women] or one number; x: the most that is safe.
  function needs(p) {
    const m = p.sex !== 'f', a = p.age || 30, pick = (x, y) => (m ? x : y), old = a > 50;
    const n = {fib: {min: old ? pick(30, 21) : pick(38, 25)}, water: {min: pick(3700, 2700)}, ala: {min: pick(1.6, 1.1)}, la: {min: old ? pick(14, 11) : pick(17, 12)},
      b1: {min: pick(1.2, 1.1)}, b2: {min: pick(1.3, 1.1)}, b3: {min: pick(16, 14)}, b5: {min: 5}, b6: {min: old ? pick(1.7, 1.5) : 1.3, max: 100}, b12: {min: 2.4}, biot: {min: 30}, chol4: {min: pick(550, 425), max: 3500}, fol: {min: 400}, vita: {min: pick(900, 700)}, retn: {max: 3000},
      vitc: {min: pick(90, 75), max: 2000}, vitd: {min: a > 70 ? 20 : 15, max: 100}, vite: {min: 15, max: 1000}, vitk: {min: pick(120, 90)},
      ca: {min: a > 70 || (old && !m) ? 1200 : 1000, max: old ? 2000 : 2500}, cr: {min: old ? pick(30, 20) : pick(35, 25)}, cu: {min: .9, max: 10}, fl: {min: pick(4000, 3000), max: 10000}, io: {min: 150, max: 1100}, fe: {min: m || old ? 8 : 18, max: 45}, mg: {min: a > 30 ? pick(420, 320) : pick(400, 310)},
      mn: {min: pick(2.3, 1.8), max: 11}, mo: {min: 45, max: 2000}, p: {min: 700, max: a > 70 ? 3000 : 4000}, k: {min: pick(3400, 2600)}, se: {min: 55, max: 400}, na: {min: 1500, max: 2300}, zn: {min: pick(11, 8), max: 40}, chol: {max: 300}, caff: {max: 400}};
    const w = p.kg || 75; Object.entries({His: 14, Ile: 19, Leu: 42, Lys: 38, Met: 19, Phe: 33, Thr: 20, Trp: 5, Val: 24}).forEach(([k, x]) => { n[k] = {min: r2_(x * w / 1000)}; });
    if (p.kcal) { n.sat = {max: Math.round(p.kcal * .1 / 9)}; n.trans = {max: r2_(p.kcal * .01 / 9)}; n.adds = {max: Math.round(p.kcal * .1 / 4)}; }
    return n;
  }
  // These two are needed together with another one.
  const WITH = {Met: 'Cys', Phe: 'Tyr'};
  const counted = (v, k, o) => { const x = val(v, k, o), w = WITH[k] ? v[AT[WITH[k]]] : 0; return x === null || w === null ? null : x + w; };
  // The totals of t with null where too little is known to judge: half of the calories must come from foods with a value, unless what is known settles it already.
  const known = (t, need) => t.v.map((x, i) => { const n = (need && need[LIST[i].k]) || {}; return (t.g > 0 && t.w[i] / t.g >= .5) || (x > 0 && (i === AT.water || (n.min > 0 && x >= n.min) || (n.max > 0 && x > n.max))) ? x : null; });

  // ---- energy
  const ACTIVITY = [['0', 'None', 'Only what your body needs at rest', 0], ['1', 'Mostly sitting', 'Desk work or studying, little walking', .2], ['2', 'Lightly active', 'On your feet a part of the day', .375], ['3', 'Moderately active', 'On your feet most of the day', .55], ['4', 'Very active', 'Physical work', .725]];
  // p: {sex, age, cm, kg, fat (percent), bmrBy: ''|'fat'|'own', bmr, act}
  function bmr(p) {
    if (p.bmrBy === 'own' && p.bmr > 0) return p.bmr;
    if (p.bmrBy === 'fat' && p.fat > 0) return 370 + 21.6 * p.kg * (1 - p.fat / 100);
    return 10 * p.kg + 6.25 * p.cm - 5 * p.age + (p.sex === 'f' ? -161 : 5);
  }
  // Exercise takes the place of a part of the usual day.
  function burned(p, exKcal, exMin, eaten) {
    const b = bmr(p), base = b * (ACTIVITY.find(x => x[0] === String(p.act)) || ACTIVITY[1])[3], left = Math.max(0, base * (1 - Math.min(16, (exMin || 0) / 60) / 16));
    const tef = p.tef ? (eaten || 0) * .1 : 0;
    return {bmr: b, base: left, ex: exKcal || 0, tef: tef, all: b + left + (exKcal || 0) + tef, usual: b + base};
  }
  const KG = 7700;
  // pace: kg a week, minus is losing. Never under what keeps a person healthy.
  function goalKcal(p, b, pace, addEx) {
    const want = ((addEx ? b.bmr + b.base + b.ex : b.usual) + pace * KG / 7) / (p.tef ? .9 : 1), floor = p.sex === 'f' ? 1200 : 1500;
    return {kcal: Math.round(Math.max(want, Math.min(floor, b.usual))), low: want < floor && pace < 0};
  }
  // ---- macros in g. m: {by: 'ratio'|'fixed'|'keto'|'kg', p, c, f, keto, kgp, net}
  const KETO = {strict: ['Strict', 1, 20], moderate: ['Moderate', 1.5, 25], relaxed: ['Relaxed', 1.8, 40]};
  function macros(m, kcal, p) {
    let P, C, F;
    if (m.by === 'fixed') { P = m.p; C = m.c; F = m.f; }
    else if (m.by === 'keto') { const k = KETO[m.keto] || KETO.moderate, lean = p.kg * (1 - (p.fat || (p.sex === 'f' ? 28 : 20)) / 100); P = k[1] * lean; C = k[2]; F = Math.max(20, (kcal - 4 * (P + C)) / 9); }
    else if (m.by === 'kg') { P = (m.kgp || 2) * p.kg; F = (m.kgf || .9) * p.kg; C = Math.max(0, (kcal - 4 * P - 9 * F) / 4); }
    else { const s = (m.p || 0) + (m.c || 0) + (m.f || 0) || 1; P = kcal * m.p / s / 4; C = kcal * m.c / s / 4; F = kcal * m.f / s / 9; }
    return {prot: Math.round(P), carb: Math.round(C), fat: Math.round(F)};
  }

  // ---- scores: 100 when everything is between its least and its most
  const one = (x, t) => { if (!t || (t.min === undefined && t.max === undefined) || x === null) return null; if (t.max !== undefined && t.max !== null && x > t.max) return t.max / x * 100; if (t.min) return Math.min(100, x / t.min * 100); return 100; };
  const VIT = ['b1', 'b2', 'b3', 'b5', 'b6', 'b12', 'fol', 'vita', 'vitc', 'vitd', 'vite', 'vitk', 'chol4'], MIN = ['ca', 'cu', 'fe', 'mg', 'mn', 'p', 'k', 'se', 'na', 'zn'];
  const SCORES = [
    ['all', 'All targets', 'Everything with a target.', ['prot', 'carb', 'fat', 'fib', 'ala', 'la'].concat(VIT, MIN)], ['vit', 'Vitamins', '', VIT], ['min', 'Minerals', '', MIN], ['elec', 'Electrolytes', 'For fluid balance, nerves and muscles.', ['na', 'k', 'mg', 'ca']],
    ['anti', 'Antioxidants', 'They protect your cells.', ['vita', 'vitc', 'vite', 'se', 'cu', 'mn', 'zn']], ['immune', 'Immune support', 'What your defences need.', ['vita', 'vitc', 'vitd', 'vite', 'b6', 'fol', 'b12', 'fe', 'cu', 'se', 'zn']], ['meta', 'Metabolism', 'To turn food into energy.', ['b1', 'b2', 'b3', 'b5', 'b6', 'b12', 'fe', 'mg', 'mn', 'p']],
    ['bone', 'Bone health', '', ['ca', 'vitd', 'vitk', 'mg', 'p', 'prot', 'zn', 'cu', 'mn']], ['blood', 'Blood health', '', ['fe', 'b12', 'fol', 'b6', 'cu', 'vitc', 'vitk']], ['oral', 'Oral health', 'Teeth and gums.', ['ca', 'p', 'vitd', 'vitc', 'vita', 'adds']],
    ['keto', 'Keto', 'Few net carbs, enough fat and electrolytes.', ['net', 'prot', 'fat', 'na', 'k', 'mg']], ['plant', 'Plant-based', 'What is easily missed without animal food.', ['prot', 'b12', 'fe', 'zn', 'ca', 'vitd', 'ala', 'se', 'Lys']], ['women', "Women's health", '', ['fe', 'fol', 'ca', 'vitd', 'b12', 'mg', 'chol4', 'fib']], ['men', "Men's health", '', ['zn', 'se', 'mg', 'vitd', 'k', 'fib', 'ala', 'sat']],
    ['calc', 'Calcium absorption', 'Calcium and what helps you take it up.', ['ca', 'vitd', 'mg', 'vitk']], ['peri', 'Perimenopause', '', ['ca', 'vitd', 'mg', 'prot', 'fib', 'ala', 'b6', 'b12', 'fe']], ['muscle', 'Muscle and recovery', 'For building muscle after training.', ['prot', 'Leu', 'mg', 'zn', 'vitd', 'k', 'fe', 'ala', 'kcal']]
  ].map(x => ({k: x[0], n: x[1], d: x[2], l: x[3]}));
  function score(list, v, t, o) { const a = list.map(k => (k === 'carb' && !t.carb && t.net ? 'net' : k)).map(k => ({k: k, s: one(counted(v, k, o), t[k])})).filter(x => x.s !== null); return a.length ? {s: Math.round(a.reduce((x, y) => x + y.s, 0) / a.length), l: a} : null; }

  // ---- balances between two nutrients
  const BAL = [['Calcium : magnesium', 'ca', 'mg', 1.7, 2.8, 2.3], ['Potassium : sodium', 'k', 'na', 2, 10, 4], ['Zinc : copper', 'zn', 'cu', 8, 15, 10], ['Omega-6 : omega-3', 'o6', 'o3', 1, 4, 2], ['Calcium : oxalate', 'ca', 'oxal', 1.3, 20, 3]].map(x => ({n: x[0], a: x[1], b: x[2], min: x[3], max: x[4], best: x[5]}));
  // Acid load for the kidneys in mEq: minus is alkaline.
  const pral = v => .49 * (v[AT.prot] || 0) + .037 * (v[AT.p] || 0) - .021 * (v[AT.k] || 0) - .026 * (v[AT.mg] || 0) - .013 * (v[AT.ca] || 0);

  // ---- measurements: key, name, unit, part, decimals
  const BIO = `weight|Weight|kg|Body;fat|Body fat|%|Body;waist|Waist|cm|Body;muscle|Skeletal muscle|kg|Body;ffm|Fat-free mass|kg|Body;tbw|Total body water|%|Body;height|Height|cm|Body;chest|Chest|cm|Body;bust|Bust|cm|Body;hip|Hip|cm|Body;neck|Neck|cm|Body;bicep|Bicep|cm|Body;uarm|Upper arm|cm|Body;forearm|Forearm|cm|Body;wrist|Wrist|cm|Body;thigh|Thigh|cm|Body;calf|Calf|cm|Body;temp|Body temperature|°C|Body;tempv|Temperature difference|°C|Body;skin|Skin temperature|°C|Body;ready|Readiness|/100|Body;recov|Recovery|%|Body;stool|Stool|type 1–7|Body
bp|Blood pressure|mmHg|Heart;hr|Heart rate|bpm|Heart;rhr|Resting heart rate|bpm|Heart;hrv|Heart rate variability|ms|Heart;spo2|Oxygen in blood|%|Heart;vo2|VO₂ max|ml/kg/min|Heart;resp|Breathing rate|/min|Heart;pwv|Pulse wave velocity|m/s|Heart
glu|Blood glucose|mmol/L|Blood tests;ketb|Ketones in blood|mmol/L|Blood tests;ketr|Ketones in breath|ppm|Blood tests;ketu|Ketones in urine|mmol/L|Blood tests;hba|HbA1c|%|Blood tests;insulin|Insulin|mU/L|Blood tests;tc|Total cholesterol|mmol/L|Blood tests;ldl|LDL cholesterol|mmol/L|Blood tests;hdl|HDL cholesterol|mmol/L|Blood tests;tg|Triglycerides|mmol/L|Blood tests;ferr|Ferritin|µg/L|Blood tests;hb|Haemoglobin|g/dL|Blood tests;vd|Vitamin D (25-OH)|nmol/L|Blood tests;crp|C-reactive protein|mg/L|Blood tests
mood|Mood|1–5|Mind;energy|Energy level|1–5|Mind;stress|Stress|1–5|Mind
sleep|Sleep|h|Sleep;sscore|Sleep score|/100|Sleep;deep|Deep sleep|h|Sleep;rem|REM sleep|h|Sleep;light|Light sleep|h|Sleep;awake|Awake at night|h|Sleep`
    .split(/[;\n]/).map(x => { const a = x.split('|'); return {k: a[0], n: a[1], u: a[2], g: a[3]}; });

  // ---- activities with how many times the energy of resting they take (Compendium of Physical Activities)
  const MOVES = `Walking, slow|2.8;Walking, normal pace|3.5;Walking, brisk|4.8;Walking uphill|5.3;Hiking|6;Hiking with a backpack|7.8;Treadmill walking, incline|5.3;Stairs, climbing|6.8;Stair machine|9
Running, 8 km/h|8.3;Running, 9.7 km/h|9.8;Running, 11 km/h|11;Running, 13 km/h|11.8;Jogging|7;Running intervals|10;Trail running|9
Cycling, easy|4;Cycling, commuting|6.8;Cycling, 19–22 km/h|8;Cycling, 22–26 km/h|10;Mountain biking|8.5;Exercise bike, light|4.8;Exercise bike, moderate|6.8;Exercise bike, hard|8.8;Spinning class|8.5;E-bike|4
Weight training, light|3.5;Weight training, normal|5;Weight training, hard|6;Bodyweight exercises, moderate|3.8;Bodyweight exercises, hard|8;Circuit training|7.5;Kettlebells|9.8;CrossFit type training|8;HIIT|8;Core training|2.8
Rowing machine, moderate|4.8;Rowing machine, hard|8.5;Elliptical trainer|5;Ski machine|6.8;Jump rope|11;Battle ropes|8;Sled push|8
Swimming, easy|5.8;Swimming laps, hard|9.8;Swimming, breaststroke|5.3;Aqua fitness|5.5;Water polo|10;Surfing|3;Paddle boarding|6;Kayaking|5;Rowing on water|7;Sailing|3;Diving|7
Football, for fun|7;Football, match|10;Futsal|8;Basketball, for fun|6;Basketball, match|8;Volleyball|4;Beach volleyball|8;Tennis, singles|8;Tennis, doubles|6;Padel|6;Badminton, for fun|5.5;Badminton, match|7;Table tennis|4;Squash|7.3;Hockey|7.8;Handball|12;Rugby|8.3;Baseball or softball|5;Cricket|4.8;Golf, walking|4.8;Frisbee|3
Boxing, bag|5.5;Boxing, sparring|7.8;Martial arts|10.3;Muay Thai|10.3;Judo or jiu-jitsu|10.3;Tai chi|3;Fencing|6
Yoga|2.5;Power yoga|4;Pilates|3;Stretching|2.3;Aerobics, light|5;Aerobics, hard|7.3;Step aerobics|7.5;Zumba|6.5;Dancing|5;Ballet|5;Climbing|8;Bouldering|5.8
Skiing, downhill|5.3;Cross-country skiing|9;Snowboarding|5.3;Ice skating|7;Inline skating|7.5;Skateboarding|5;Horse riding|5.5
Cleaning the house|3.3;Cooking|2;Gardening|3.8;Mowing the lawn|5.5;Moving house|5.8;Shopping|2.3;Playing with children|4;Shovelling snow|6;Building work|4;Carrying boxes upstairs|7.5;Washing the car|3.5;Sauna|1.5`
    .split(/[;\n]/).map(x => { const a = x.split('|'); return {n: a[0], m: Number(a[1])}; });
  // Only what comes on top of resting: that part is already in the day.
  const moveKcal = (met, kg, min) => Math.max(0, (met - 1) * kg * min / 60 * 1.05);

  // ---- ready-made charts
  const CHARTS = [['Weight and body fat', ['b:weight', 'b:fat']], ['Energy eaten and burned', ['n:kcal', 'e:burned']], ['Weight and waist', ['b:weight', 'b:waist']], ['Protein', ['n:prot']], ['Blood pressure', ['b:bp', 'b:bp2']], ['Blood pressure and heart rate', ['b:bp', 'b:hr']], ['Glucose ketone index', ['x:gki']],
    ['Cholesterol', ['b:ldl', 'b:hdl']], ['Triglycerides and HDL', ['b:tg', 'b:hdl']], ['Sleep', ['b:sleep', 'b:deep']], ['Sleep and resting heart rate', ['b:sleep', 'b:rhr']], ['All-targets score', ['s:all']], ['Water', ['w:water']]].map(x => ({n: x[0], s: x[1]}));

  const fmt = (x, u) => { if (x === null || x === undefined || Number.isNaN(x)) return '–'; const a = Math.abs(x); return a === 0 ? '0' : a >= 1000 && u !== 'kcal' ? Math.round(x).toLocaleString('en') : a >= 100 ? String(Math.round(x)) : a >= 10 ? String(Math.round(x * 10) / 10) : a >= .1 ? String(Math.round(x * 100) / 100) : a < .001 ? '<0.001' : String(Math.round(x * 1000) / 1000); };
  return {LIST, N, AT, BY, PARTS, parse, pack, sh, blank, add, net, val, needs, WITH, counted, known, ACTIVITY, bmr, burned, KG, goalKcal, KETO, macros, one, SCORES, score, BAL, pral, BIO, MOVES, moveKcal, CHARTS, fmt};
})();
