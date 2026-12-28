'use strict';
// Reads ingredient lines, recipe pages, nutrition labels and barcodes. No screen.
const Parse = (() => {
  const fold = Words.fold, esc_ = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // ------------------------------------------------------------ numbers and ingredient lines
  const FR = {'½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8'};
  const plainFr = t => String(t).replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, c => ' ' + FR[c]).replace(/[⁄∕]/g, '/').replace(/(\d)\s*\/\s*(\d)/g, '$1/$2');
  // '1 1/2', '1½', '2,5', '1/2', also sums such as '120+30' and minus
  function number(t) {
    t = plainFr(t).trim();
    if (/^[-\d.,+ ]+$/.test(t) && t.includes('+')) { const p = t.split('+').map(number); return p.some(Number.isNaN) ? NaN : p.reduce((a, b) => a + b, 0); }
    let m = /^(-?)(\d+)\s+(\d+)\/(\d+)$/.exec(t); if (m) return m[4] === '0' ? NaN : (m[1] ? -1 : 1) * (Number(m[2]) + m[3] / m[4]);
    m = /^(-?)(\d+)\/(\d+)$/.exec(t); if (m) return m[3] === '0' ? NaN : (m[1] ? -1 : 1) * m[2] / m[3];
    t = t.replace(',', '.'); return /^-?(\d+(\.\d*)?|\.\d+)$/.test(t) ? Number(t) : NaN;
  }
  // Units. g or ml: how much one is. pc: a kind of piece. n: how it is called in the app. The Vietnamese ones apart, with their accents.
  const U = {}, UV = {}, unit = (names, n, o) => names.split(',').forEach(k => { U[fold(k)] = Object.assign({n: n}, o); }), unitV = (names, n, o) => names.split(',').forEach(k => { UV[k] = Object.assign({n: n}, o); });
  unit('g,gr,gram,grams,gramme,grammes,gramm,grammen,grs', 'g', {g: 1}); unit('kg,kgs,kilo,kilogram,kilos,kilogramme,kilogrammes,kilograms', 'g', {g: 1000}); unit('mg', 'g', {g: .001}); unit('oz,ounce,ounces', 'g', {g: 28.35}); unit('lb,lbs,pound,pounds', 'g', {g: 453.6}); unit('pond,pfund,livre,livres', 'g', {g: 500}); unit('ons', 'g', {g: 100});
  unit('ml,milliliter,millilitre,millilitres,milliliters,mls,cc,cm3', 'ml', {ml: 1}); unit('cl,centiliter,centilitres,centilitre', 'ml', {ml: 10}); unit('dl,deciliter,decilitre,decilitres', 'ml', {ml: 100}); unit('l,liter,litre,litres,liters,ltr', 'ml', {ml: 1000}); unit('pint,pints', 'ml', {ml: 500}); unit('quart,quarts', 'ml', {ml: 946}); unit('fl oz,fluid ounce,fluid ounces', 'ml', {ml: 29.6});
  unit('el,els,eetl,eetlepel,eetlepels,eetlepeltjes,soeplepel,soeplepels,cas,cs,c a s,c a soupe,c soupe,cuill a soupe,cuil a soupe,cuillere a soupe,cuilleres a soupe,cuillere soupe,cuilleres soupe,cuillerees a soupe,cuilleree a soupe,cuil soupe,essloffel,essl,tbsp,tbsps,tbs,tblsp,tablespoon,tablespoons', 'tbsp', {ml: 15});
  unit('kl,tl,koffiel,theel,koffielepel,koffielepels,koffielepeltje,koffielepeltjes,theelepel,theelepels,theelepeltje,theelepeltjes,cac,cc,c a c,c a cafe,c cafe,cuill a cafe,cuil a cafe,cuillere a cafe,cuilleres a cafe,cuillere cafe,cuilleres cafe,cuillere a the,cuilleres a the,cuilleree a cafe,cuil cafe,teeloffel,teel,tsp,tsps,teaspoon,teaspoons', 'tsp', {ml: 5});
  unit('cup,cups,kop,koppen,kopje,kopjes,tas,tassen,tasje,mok,tasse,tasses,mug,mugs,beker,bekers,becher', 'cup', {ml: 240}); unit('kopje,kopjes,tas,tasje', 'cup', {ml: 150}); unit('beker,bekers,becher', 'cup', {ml: 200}); unit('glas,glazen,glaasje,glaasjes,verre,verres,glass,glasses,glaser', 'glass', {ml: 200}); unit('borrelglas,shot,shots', 'shot', {ml: 40}); unit('bowl,bowls,kom,kommen,kommetje,bol de,bols de,schaaltje,schusselchen,schale', 'bowl', {pc: 'bowl'}); unit('fles,flesje,bouteille,bouteilles,flasche,flaschen,bottle,bottles', 'bottle', {pc: 'bottle'});
  unit('snuf,snufje,snufjes,snuifje,snuifjes,pincee,pincees,prise,prisen,pinch,pinches,dash,dashes,mespunt,mespuntje,mespuntjes,msp,messerspitze,pointe de couteau,klein snufje', 'pinch', {g: .4}); unit('scheut,scheutje,scheutjes,geutje,filet d,filet de,trait,traits,splash,splashes,drizzle,glug,schuss', 'splash', {ml: 10}); unit('druppel,druppels,drop,drops,goutte,gouttes,tropfen', 'drop', {ml: .05}); unit('handvol,handje,handjes,handjevol,poignee,poignees,handful,handfuls,handvoll', 'handful', {pc: 'handful'}); unit('klont,klontje,klontjes,klont de,noix de,noisette de,noix d,knob,knobs,stukje de,flocke,flockchen,stich', 'knob', {pc: 'knob'});
  unit('teen,teentje,teentjes,tenen,teen de,gousse,gousses,zehe,zehen,clove,cloves', 'clove', {pc: 'clove'}); unit('snee,sneetje,sneetjes,sneden,snede,plak,plakje,plakjes,plakken,schijf,schijven,schijfje,schijfjes,tranche,tranches,rondelle,rondelles,scheibe,scheiben,slice,slices,rasher,rashers,vel,vellen,feuille de brick', 'slice', {pc: 'slice'}); unit('blik,blikje,blikjes,blikken,boite,boites,dose,dosen,can,cans,tin,tins,conserve,boite de conserve', 'can', {pc: 'can', can: 1}); unit('bocal,bocaux,jar,jars,potje,potjes,pot,potten,pots', 'jar', {pc: 'jar', can: 1});
  unit('stuk,stuks,stukken,stukje,stukjes,st,pce,pces,pc,pcs,piece,pieces,morceau,morceaux,stuck,stucke,item,items,whole,hele,struik,struiken,struikje,struikjes,stronk,stronkje,stronkjes,krop,kroppen,knol,knollen,head,heads,tete,tetes,kopf,knolle,knollen,bulb,bulbs,ear,ears,kolf,kolven,boule,boules,bol,bollen,bolletje,bolletjes,kugel,ball,balls', 'piece', {pc: 'piece'}); unit('bos,bosje,bosjes,bussel,busseltje,bundel,bundeltje,bouquet,bouquets,botte,bottes,bund,bunch,bunches', 'bunch', {pc: 'bunch'}); unit('takje,takjes,tak,takken,twijgje,twijgjes,brin,brins,branche,branches,zweig,zweige,sprig,sprigs,stengel,stengels,tige,tiges,stick,sticks,stalk,stalks,stok,stokje,stokjes,baton,batons,stange,stangen,stiel,stiele', 'sprig', {pc: 'sprig'}); unit('blaadje,blaadjes,blad,bladeren,bladen,feuille,feuilles,blatt,blatter,leaf,leaves', 'leaf', {pc: 'leaf'});
  unit('pakje,pak,pakjes,pakken,paquet,paquets,packung,pck,packchen,paket,pack,packs,packet,packets,package,packages,doos,doosje,bakje,bakjes,barquette,barquettes,zak,zakken,bag,bags,brique,briques,brik,rouleau,rouleaux,rol,rollen,rolle,carton,tub,block,blocks', 'pack', {pc: 'pack', can: 1}); unit('sachet,sachets,zakje,zakjes,tutchen,beutel,envelope,envelopes', 'sachet', {pc: 'sachet', can: 1}); unit('portie,porties,portion,portions,serving,servings', 'portion', {pc: 'portion'}); unit('plate,plates,bord,borden,bordje,assiette,assiettes,teller', 'plate', {pc: 'plate'}); unit('blok,blokje,blokjes,cube,cubes,wurfel,carre,carres,square,squares,blokje de', 'cube', {pc: 'cube'}); unit('cm,centimeter,centimeters,centimetre,centimetres', 'cm', {pc: 'cm'}); unit('duim,duimpje,thumb,thumb sized piece,thumb sized piece of,thumbsized piece', 'piece', {pc: 'piece'}); unit('inch,inches', 'cm', {pc: 'cm', x: 2.5}); unit('dozijn,douzaine,dozen,dutzend', 'piece', {pc: 'piece', x: 12});
  unitV('g,gr,gam,gram', 'g', {g: 1}); unitV('kg,ký,kí,kilô,cân', 'g', {g: 1000}); unitV('lạng,lạng ta', 'g', {g: 100}); unitV('ml', 'ml', {ml: 1}); unitV('l,lít,lit', 'ml', {ml: 1000}); unitV('xị', 'ml', {ml: 250});
  unitV('muỗng canh,muỗng súp,muỗng ăn,muỗng ăn cơm,muỗng ăn canh,muỗng,thìa canh,thìa súp,thìa ăn,thìa ăn cơm,thìa,mcanh,m canh,tbsp,muổng canh', 'tbsp', {ml: 15}); unitV('muỗng cà phê,muỗng cafe,muỗng café,muỗng cf,thìa cà phê,thìa cafe,thìa café,thìa nhỏ,muỗng nhỏ,muỗng trà,m cà phê,mcf,tsp,muổng cà phê', 'tsp', {ml: 5});
  unitV('chén,bát con', 'bowl', {ml: 200, pc: 'bowl'}); unitV('bát', 'bowl', {ml: 250, pc: 'bowl'}); unitV('cốc', 'cup', {ml: 240}); unitV('ly', 'glass', {ml: 200}); unitV('tô', 'bowl', {pc: 'bowl', big: 1}); unitV('dĩa,đĩa', 'plate', {pc: 'plate'}); unitV('phần,suất', 'portion', {pc: 'portion'}); unitV('nhúm,chút xíu', 'pinch', {g: .5}); unitV('ít,chút', 'little', {pc: 'little'}); unitV('nắm', 'handful', {pc: 'handful'});
  unitV('tép,nhánh tỏi', 'clove', {pc: 'clove'}); unitV('lát,khoanh', 'slice', {pc: 'slice'}); unitV('lon,hộp,hủ,hũ', 'can', {pc: 'can', can: 1}); unitV('gói,bịch,túi,vỉ', 'pack', {pc: 'pack', can: 1}); unitV('bó,mớ', 'bunch', {pc: 'bunch'}); unitV('cái,quả,trái,củ,con,ổ,bìa,miếng,khúc,cục,chiếc,bắp,cây to', 'piece', {pc: 'piece'}); unitV('cây,nhánh,cọng,tai,thanh', 'sprig', {pc: 'sprig'}); unitV('lá', 'leaf', {pc: 'leaf'}); unitV('viên', 'cube', {pc: 'cube'});
  const longest = l => Object.keys(l).sort((a, b) => b.length - a.length).map(k => k.split(' ').map(esc_).join('[\\s.]+')).join('|'), UR = new RegExp('^\\s*(' + longest(U) + ')(?![\\p{L}\\d])', 'u'), URV = new RegExp('^\\s*(' + longest(UV) + ')(?![\\p{L}\\d])', 'u');

  // Typical weights, by the English name of the food.
  const T_ = l => l.map(x => [new RegExp('\\b(' + x[0] + ')'), x[1]]), table = (l, n, d) => { const x = l.find(y => y[0].test(n)); return x ? x[1] : d; };
  const PIECE = T_([['egg yolk', 17], ['egg white', 34], ['egg', 52], ['garlic', 4], ['shallot', 25], ['scallion|spring onion', 15], ['onion', 110], ['carrot', 70], ['sweet potato', 200], ['potato', 130], ['cherry tomato|tomato cherry', 15], ['tomato', 110], ['leek', 150], ['celeriac', 500], ['celery', 45], ['cucumber', 300], ['courgette|zucchini', 220], ['aubergine|eggplant', 280], ['pepper sweet|bell', 150], ['chili', 8], ['mushroom', 15], ['cauliflower', 600], ['broccoli', 350], ['cabbage', 900], ['lettuce', 300], ['chicory|witloof|endive', 130], ['avocado', 150], ['lemon', 85], ['lime', 60], ['apple', 160], ['banana', 118], ['orange', 150], ['pear', 170], ['peach', 130], ['mango', 220], ['pineapple', 900], ['strawberr', 15], ['kiwi', 75], ['plum|prune', 10], ['chicken', 150], ['fish|salmon', 140], ['shrimp', 12], ['sausage', 100], ['steak|beef', 180], ['pork', 150], ['bacon', 15], ['ham', 30], ['cheese', 25], ['tofu', 200], ['bread', 35], ['tortilla|wrap', 50], ['waffle', 50], ['pancake', 60], ['ginger', 15], ['biscuit|cookie', 10], ['yogurt', 125], ['nut|almond', 2], ['cake|pie|tart', 100], ['pizza', 350], ['burger', 110], ['roll|bun', 55]]);
  const SLICE = T_([['bread|toast', 35], ['baguette', 20], ['cheese', 22], ['ham dry', 12], ['ham', 25], ['turkey|chicken', 20], ['salami|chorizo|sausage', 8], ['bacon', 15], ['salmon', 25], ['tomato', 15], ['cucumber', 7], ['lemon|lime', 8], ['orange', 15], ['ginger', 3], ['onion', 10], ['apple', 20], ['pineapple', 80], ['gelatin', 2], ['puff|pastry|dough|phyllo', 45], ['cake|pie|tart', 100], ['pizza', 110], ['beef|pork', 60], ['aubergine|eggplant', 20]]);
  const SPRIG = T_([['celery', 45], ['lemon grass', 15], ['cinnamon', 3], ['vanilla', 3], ['leek', 150], ['scallion', 15], ['carrot', 70], ['butter', 113], ['asparagus', 20], ['rhubarb', 60], ['cabbage', 40], ['thyme', .8], ['rosemary', 2], ['parsley|coriander|dill|mint|basil', 1.5], ['chives', .3], ['ginger', 15], ['garlic', 4], ['wood ear|mushroom', 4], ['anise', 1.5], ['surimi', 15], ['chili', 8]]);
  const BUNCH = T_([['asparagus', 500], ['radish', 150], ['carrot', 400], ['scallion', 100], ['leek', 450], ['broccoli', 400], ['spinach|cabbage|kale|chard|vegetable', 300], ['watercress', 100], ['grape', 400], ['noodle', 50], ['chives', 20], ['rosemary|thyme|bay|sage|bouquet|lemon grass', 15], ['.', 40]]);
  const HANDFUL = T_([['spinach|lettuce|arugula|cress|kale', 25], ['parsley|coriander|basil|mint|chives|dill|chervil|tarragon', 10], ['pasta|rice|oat|lentil', 60], ['.', 30]]);
  const KNOB = T_([['butter|margarine|lard|ghee', 15], ['ginger|galangal|turmeric', 15], ['.', 15]]);
  const CUBE = T_([['stock|soup|bouillon', 10], ['tofu|cheese', 15], ['chocolate', 8], ['sugar', 5], ['butter', 15], ['.', 10]]);
  const PACK = T_([['yeast', 7], ['baking powder', 15], ['vanilla|sugar', 8], ['saffron', .1], ['gelatin', 9], ['pudding', 40], ['puff|pie crust|pizza dough', 250], ['phyllo', 250], ['pasta|rice noodle', 500], ['noodle', 250], ['rice', 500], ['butter|margarine', 250], ['cream cheese|cheese cream|mascarpone|ricotta|quark', 250], ['bacon', 125], ['ham', 150], ['cream', 200], ['cheese feta|halloumi', 200], ['mozzarella', 125], ['cheese', 200], ['tofu', 300], ['spinach', 300], ['mushroom', 250], ['tomato cherry', 250], ['tomato', 500], ['berr', 200], ['salmon|fish|shrimp', 200], ['milk|stock|broth|juice', 1000], ['coconut', 400], ['biscuit|speculoos', 250], ['flour|sugar', 1000], ['crumb', 200], ['chicken|beef|pork', 400], ['spice|powder|curry|anise', 5], ['nut|seed|raisin', 100], ['bean|corn|pea|lentil', 380], ['.', 200]]);
  const CAN = T_([['tuna', 140], ['sardine|mackerel|anchovy', 100], ['corn', 285], ['tomato paste', 70], ['tomato', 400], ['chickpea|bean|lentil', 250], ['coconut', 400], ['condensed|evaporated', 390], ['pineapple|peach|pear|fruit|lychee', 340], ['olive|caper|pickle|artichoke|pesto|curry|mustard', 190], ['mushroom', 230], ['yogurt', 125], ['beer|cola|lemonade|soda', 330], ['cream', 200], ['pate|hummus', 125], ['jam|honey|peanut butter|applesauce', 350], ['.', 400]]);
  const BOWL = T_([['rice', 160], ['soup|noodle|pho|bun', 450], ['oat|porridge|muesli|granola|yogurt|quark', 200], ['corn flakes|cereal', 40], ['lettuce|salad|vegetable|spinach', 100], ['pasta', 250], ['fries', 200], ['berr|fruit|grape', 150], ['.', 300]]);
  const PLATE = T_([['fries', 250], ['pasta', 300], ['rice', 200], ['lettuce|salad|vegetable', 150], ['.', 350]]);
  // What someone usually takes when no amount is said, already cooked.
  const TAKE = T_([['rice|couscous|bulgur|quinoa', 180], ['pasta|noodle', 230], ['potato mashed', 220], ['potato', 200], ['fries', 200], ['lentil|bean|chickpea|pea', 130], ['broccoli|cauliflower|green beans|spinach|sprout|cabbage|vegetable|asparagus|leek', 150], ['lettuce|salad', 60], ['carrot|tomato|cucumber', 100], ['chicken|beef|pork|lamb|veal|turkey|duck|salmon|fish|cod|tuna', 140], ['shrimp|mussel', 120], ['tofu|tempeh|seitan', 120], ['milk|juice|coffee|tea|cola|lemonade|buttermilk', 200], ['beer', 330], ['wine white|wine red', 125], ['water', 250], ['oat', 250], ['granola|muesli', 50], ['corn flakes', 35], ['yogurt|quark', 150], ['peanut butter|chocolate hazelnut|jam|honey|syrup|cheese cream', 20], ['butter|margarine', 8], ['mayonnaise|ketchup|mustard|sauce|pesto', 15], ['oil|vinegar', 10], ['sugar', 5], ['salt|pepper|spice', 1], ['nuts|almonds|walnuts|peanuts|cashews|hazelnuts|pecans|pistachios|raisins', 30], ['berr|grape|pineapple|melon', 125], ['ice cream', 120], ['chocolate', 25], ['ham|salami|bacon', 40], ['cheese', 40], ['cream', 30], ['protein powder', 30]]);
  const DENS = T_([['stock cube', .8], ['stock|broth|bouillon|juice|wine|coconut milk|coconut water', 1], ['puree', 1.05], ['bread crumbs', .45], ['almond flour', .42], ['flour|cocoa', .53], ['starch', .6], ['rolled oats|^oats', .37], ['granola|corn flakes', .35], ['sugar powdered', .5], ['sugar', .85], ['baking soda', 1], ['baking powder', .85], ['yeast', .65], ['salt', 1.15], ['peanut butter|tahini|chocolate hazelnut', 1.07], ['butter|margarine|ghee|lard', .95], ['oil', .92], ['mayonnaise', .93], ['honey|syrup|molasses|condensed', 1.4], ['jam', 1.3], ['tomato paste|miso|curry paste|sauce oyster|sauce hoisin', 1.15], ['soy sauce|sauce fish', 1.15], ['cottage|ricotta|mascarpone|cheese cream|quark', 1], ['cheese', .42], ['milk|yogurt|cream|sauce|buttermilk', 1.02], ['rice noodle|noodle|pasta', .4], ['rice|quinoa|lentil|bulgur|couscous|semolina|polenta|barley|chickpea|mung|split', .8], ['garlic powder|onion powder', .6], ['garlic', .6], ['scallion', .4], ['ginger root|galangal|lemon grass', .45], ['parsley|coriander leaves|basil|mint|chervil|chives|dill|rosemary', .25], ['spinach|lettuce|arugula|kale|cress', .15], ['thyme|oregano|tarragon|sage|bay', .2], ['pepper black|paprika powder|chili powder|cumin|cinnamon|curry powder|turmeric|nutmeg|coriander seed|spice|anise|cardamom|cloves|caraway|ginger ground|saffron', .46], ['coconut dried', .35], ['almonds flaked', .4], ['nut|almond|raisin|seed|cranberr|flax|chia|walnut|pecan|cashew|pistach', .6], ['berr|corn|peas|edamame|bean', .63], ['shallot|onion|carrot|vegetable|pepper|cabbage|celery|tomato raw|tomato cherry|apple|potato|pumpkin|mushroom|cucumber|pineapple|mango', .6]]);
  const BIG = /(^|\s)(grote?|flinke|dikke|gros|grosse|grosses|grosser|grande?s?|large|big|jumbo|lon|lớn|to)(\s|$)/, SMALL = /(^|\s)(kleine?|klein|petite?s?|small|kleiner|kleines|mini|nhỏ|bé)(\s|$)/;
  const SIZE = '(?:grote|groot|flinke|dikke|dunne|ruime|kleine|klein|middelgrote|volle|afgestreken|gestreken|goede|gros|grosse|grosses|grande|grandes|grands|grand|petite|petites|petits|petit|belle|belles|beaux|bonne|bonnes|bon|moyen|moyenne|moyens|moyennes|large|big|generous|good|heaped|heaping|rounded|level|small|medium|sized|medium sized|scant|kleiner|kleines|grosser|gehaufte|gehaufter|gestrichene|gestrichener|gestr|geh|gut|gute|mittelgrosse|mittelgrosser|verse|fresh|frische|reife|rijpe|ripe|mure|mures|free range|extra)';
  const WORDS = {een: 1, ene: 1, 'één': 1, eentje: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, tien: 10, twaalf: 12, half: .5, halve: .5, 'een half': .5, 'een halve': .5, anderhalve: 1.5, anderhalf: 1.5, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, huit: 8, dix: 10, 'une demi': .5, 'un demi': .5, demi: .5, 'la moitie d un': .5, 'la moitie d une': .5, 'une moitie de': .5, ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eines: 1, zwei: 2, drei: 3, funf: 5, sechs: 6, 'ein halber': .5, 'eine halbe': .5, 'ein halbes': .5, halber: .5, halbe: .5, halbes: .5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, eight: 8, nine: 9, ten: 10, 'half a': .5, 'half an': .5, 'a half': .5, 'one and a half': 1.5, 'a quarter of a': .25, quarter: .25, 'een kwart': .25, kwart: .25, 'un quart de': .25, 'enkele': 3, 'een paar': 3, 'a few': 3, 'a couple of': 2, 'quelques': 3, 'einige': 3, 'ein paar': 3, 'several': 4};
  const FEW = /^(enkele|een paar|a few|quelques|einige|ein paar|several)$/, WK = Object.keys(WORDS).map(fold).sort((a, b) => b.length - a.length), WV = {'một': 1, 'nửa': .5, 'hai': 2, 'ba': 3, 'bốn': 4, 'năm': 5, 'sáu': 6, 'vài': 3, 'rưỡi': 1.5}, WF = {}; Object.keys(WORDS).forEach(k => { WF[fold(k)] = WORDS[k]; });
  const N = '(\\d+ \\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?)', WEIGHT = new RegExp(N + '\\s*(?:-|–|à|a|tot|to|bis)?\\s*(\\d+(?:[.,]\\d+)?)?\\s*(kg|kilo|kilogram|gramm|gramme|grammes|grams|gram|gr|g|ml|cl|dl|litre|liter|l|oz|ounces|ounce|lbs|lb|lang)\\b', 'i');
  const weightOf = x => { const m = WEIGHT.exec(x); if (!m) return null; const u = U[fold(m[3])] || UV[m[3]] || {g: 100}, a = number(m[1]), b = m[2] ? number(m[2]) : NaN; return {v: (Number.isNaN(b) || b <= a ? a : (a + b) / 2) * (u.g || u.ml), ml: !!u.ml, m: m[0], metric: !/oz|ounce|lb/i.test(m[3])}; };
  const EACH = /(^|\s)(each|elk|per stuk|\/ ?stuk|chacune?|piece|pro stuck|je|mỗi)(\s|$)/, PREP = /^\s*(?:[,.:×]\s*|(?:x|van|von|vom|de la|des|du|de|of the|of|à|a|met|mit|with|een)\s+|de l'|d')?\s*/i;

  // '200 g bloem' -> what it says, which food it is, and in what unit.
  // {text, a: number or null, u: unit, g|ml|pc: what the unit is, en: english name or '', q: words to search with, say, id: basic food, eat: the same cooked, sure, hard: grams said in so many words, few, x}
  function line(t) {
    const text = String(t).normalize('NFC').replace(/[\u00a0\u2000-\u200b\u202f]/g, ' ').replace(/\s+/g, ' ').trim(), vn = Words.isV(text);
    let s = plainFr(text).replace(/[–—−]/g, '-').replace(/ +/g, ' ').replace(/^[\s\-•*▢□☐✓·►▪◦‣+>.]+/, '').replace(/(\p{L})\((e?s|e?n|x|e|\/s)\)/giu, '$1$2').replace(/(\d)\s(\d{3})(?=\s*(?:g|gr|gram|gramme|ml)\b)(?!\s*(?:g|gr|ml)\s*(?:can|tin|blik|dose|boîte|pack))/gi, '$1$2').replace(/\b(\d{1,3})\.(\d{3})(?=\s*(?:g|gr|gram|gramme|grammes|ml)\b)/gi, '$1$2').trim();
    const o = {text: text, a: null, u: ''};
    // What stands between brackets: a weight is worth keeping, the rest is a remark.
    const notes = []; s = s.replace(/[([]([^)\]]*)[)\]]/g, (m, x) => { notes.push(x); return ' '; }).replace(/[()[\]]/g, ' ').replace(/ +/g, ' ').trim(); if (!s) s = notes.join(' ');
    let hard = null; notes.forEach(x => { const w = weightOf(x); if (w && (!hard || (w.metric && !hard.metric))) { hard = w; hard.each = EACH.test(fold(x)) || /^\s*(à|a|van|von|de)\s/i.test(x); } });
    s = s.replace(/^(?:ca\.?|circa|ongeveer|environ|env\.?|about|approx\.?|approximately|around|etwa|ungefähr|khoảng|±|~|≈)\s*(?=\S)/i, '');
    let f = fold(s), r = s, factor = 1;
    // Juice and peel of a lemon: 'sap van 1 citroen', 'zeste d'un citron', 'juice of 1 lemon'
    const fruit = /\b(citroen(?:en)?|limoen(?:en)?|sinaasappel(?:s|en)?|appelsien(?:en)?|citrons? verts?|citrons?|oranges?|lemons?|limes?|zitronen?|limetten?|orangen?)\b/.exec(f);
    if (fruit && !/\b\d+\s*(ml|cl|dl|el|tl|kl|cas|cac|tbsp|tsp|g)\b|lepel|spoon|cuil|loffel/.test(f)) {
      const zest = /\b(zeste?s?|rasp|schil|geraspte schil|schale|abrieb|rind)\b/.test(f + ' ' + fold(notes.join(' '))), juice = /\b(sap|sapje|juice|jus|saft|juiced)\b/.test(f + ' ' + fold(notes.join(' ')));
      if (zest || juice) {
        const m = new RegExp(N).exec(f), w = !m && WK.find(k => new RegExp('(^|[\\s\'])' + esc_(k) + '\\s').test(f.replace(/^\s*(?:zeste|jus|rasp|sap)/, '')) && k.length > 1), a = m ? number(m[1]) : w ? WF[w] : 1, kind = /limo|vert|lime|limet/.test(fruit[1]) ? 'lime' : /cit|lem|zit/.test(fruit[1]) ? 'lemon' : 'orange', en = juice ? kind + ' juice' : 'lemon peel', x = Words.FOOD[en];
        return Object.assign(o, {a: a, u: kind, pc: 'piece', each: juice ? (kind === 'orange' ? 80 : kind === 'lime' ? 30 : 40) : 4, en: en, q: en, say: en, id: x.id, eat: '', sure: true, hard: hard ? hard.v : 0});
      }
    }
    // The amount in front: a number, a range, or a word
    const m = new RegExp('^' + N + '(?:\\s*(g|gr|ml|kg|cl)?\\s*(?:-|à|a|tot|to|bis|of|or|ou|oder|en|đến|~)\\s*' + N + ')?(?!\\s*%)\\s*(?:x|×|\\*)?\\s*', 'i').exec(r);
    if (m) { o.a = number(m[1]); const b = m[3] ? number(m[3]) : NaN; if (!Number.isNaN(b)) { if (b > o.a) o.a = (o.a + b) / 2; } r = r.slice(m[0].length); }
    else if (vn) { const w = Object.keys(WV).find(k => new RegExp('^' + k + '\\s', 'i').test(r)); if (w) { o.a = WV[w]; o.few = w === 'vài'; r = r.slice(w.length).trim(); } }
    if (o.a === null && !vn) { const w = WK.find(k => new RegExp('^' + esc_(k) + "(\\s|')").test(f)); if (w) { o.a = WF[w]; o.few = FEW.test(w); r = r.slice(w.length).replace(/^['\s]+/, ''); if (/^(halve|half|halbe|halber|demi)\s/i.test(r)) { o.a = o.a * .5; r = r.replace(/^\S+\s+/, ''); } } }
    // A little of something, without a number
    let little = false; { const w = /^(?:een |un |ein |a |một |1 )?(beetje|wat|peu|wenig|etwas|little|bit|some|ít|chút|chút xíu)\s+(?:of |de |d'|van )?/i.exec((o.a === 1 && !m ? 'a ' : '') + r); if (w) { r = r.slice(w[0].length - (o.a === 1 && !m ? 2 : 0)); little = true; o.a = null; } }
    // '2 x 400 g tins', '1 blik van 400 g', '3 kipfilets van 150 g': a size of its own
    const takeUnit = (txt, viet) => {
      // 'œ' and 'ß' become two letters when folded, so what is left is cut by counting from the end where the lengths differ.
      const z = (viet ? URV : UR).exec(viet ? txt.toLowerCase() : fold(txt).replace(/[’']/g, ' ')); if (!z) return null;
      const k = z[1].replace(/[\s.]+/g, ' ').trim(); if (!viet && /^\s*(bouquet garni|glass noodle|leaf spinach|pot roast|stick cinnamon|cup mushroom)/.test(fold(txt))) return null; const u = (viet ? UV : U)[k]; if (!u) return null;
      // 'quả bơ' is an avocado and 'củ cải' a radish: there the counting word belongs to the name.
      const left = txt.slice(z[0].length).replace(/^\s*\.?/, ''), own = viet && /piece|sprig|leaf/.test(u.pc || '') && Words.english(txt.split(/[,;(]/)[0]); return {k: k, u: u, rest: own ? txt.trim() : left};
    };
    const tryUnit = () => {
      if (vn) { const x = takeUnit(r, true); if (x) return x; }
      const x = takeUnit(r, false); if (x) return x;
      const z = new RegExp('^\\s*(?:' + SIZE + '[\\s,]+)+', 'i').exec(fold(r)); if (z) { const y = takeUnit(r.slice(z[0].length), false); if (y) { y.size = z[0]; return y; } }
      return null;
    };
    let un = null;
    { const w = new RegExp('^' + N + '\\s*(g|gr|gram|grams|gramme|grammes|ml|cl|kg|oz)\\b[\\s-]*', 'i').exec(r); if (m && w) { const x = U[fold(w[2])]; hard = {v: number(w[1]) * (x.g || x.ml), each: true, metric: true}; r = r.slice(w[0].length); un = tryUnit(); if (un) { r = un.rest; un = un.u; } else { un = {n: 'piece', pc: 'piece'}; } } }
    if (!un && o.a !== null) { const x = tryUnit(); if (x) { un = x.u; if (x.size) { const z = ' ' + x.size + ' '; factor = BIG.test(z) ? 1.3 : SMALL.test(z) ? .7 : 1; if (/heap|gehauf|ruime|bombee/.test(z)) factor = 1.3; } r = x.rest; } }
    // '1 snufje', 'snufje zout', 'scheut olie', 'teentje look': a unit without a number is one
    if (!un && o.a === null && !little && !vn) { const x = tryUnit(); if (x && !x.u.g || (x && /pinch/.test(x.u.n))) { const left = Words.find(x.rest); if (left && x.rest.trim()) { un = x.u; r = x.rest; o.a = 1; } } }
    // Both a volume and a weight, or two units: '1 cup / 240 ml milk', '1 lb (450 g)', '1 cup + 2 tbsp flour'
    if (un) {
      let z = new RegExp('^\\s*(?:/|\\||=|-|of|or|ou)\\s*' + N + '\\s*([a-z]+)\\.?\\s', 'i').exec(r + ' '); if (z && U[fold(z[2])] && (U[fold(z[2])].g || U[fold(z[2])].ml)) { const x = U[fold(z[2])]; if (!un.g || /^(oz|lb|ounce|pound)/.test('')) { if (x.g) hard = {v: number(z[1]) * x.g, each: false, metric: true}; else if (!un.g && x.ml === 1) { o.a = number(z[1]) * x.ml; un = x; } } else if (x.g === 1 || x.g === 1000) { o.a = number(z[1]); un = x; } r = r.slice(z[0].length); }
      z = new RegExp('^\\s*(?:\\+|plus|en|and|et|und)\\s*' + N + '\\s*([a-z]+)\\.?\\s', 'i').exec(r + ' '); if (z) { const x = U[fold(z[2])]; if (x && ((un.ml && x.ml) || (un.g && x.g))) { const k = un.ml ? 'ml' : 'g'; o.a = (o.a * un[k] + number(z[1]) * x[k]) / un[k]; r = r.slice(z[0].length); } }
      if (/^\s*(\d|[a-z]+ ?ca\.?)?/i.test(r)) { const w = new RegExp('^\\s*(?:van|von|de|à|a|of|ca\\.?|circa|environ|zu|,)?\\s*(?:van|de|ca\\.?|circa|environ|ongeveer|je)?\\s*' + N + '\\s*(g|gr|gram|gramme|grammes|ml|cl|kg)\\b\\.?\\s*', 'i').exec(r); if (w && !un.g && !un.ml) { const x = U[fold(w[2])]; hard = {v: number(w[1]) * (x.g || x.ml), each: true, metric: true}; r = r.slice(w[0].length); } }
    }
    // The amount behind: 'Thịt bò 300g', 'bloem: 200 g', 'eieren 3'
    if (o.a === null && !little) {
      const z = new RegExp('^(.{2,}?)[\\s:.,\\-]+(?:ca\\.?|circa|khoảng|x)?\\s*' + N + '(?:\\s*(?:-|đến|tot|à)\\s*' + N + ')?\\s*([^\\d]*)$', 'i').exec(r);
      if (z && !Number.isNaN(number(z[2])) && !/(\bnr|\bt|type|số|%)\s*$/i.test(z[1]) && !/^\s*(%|cm\b|mm\b|min)/i.test(z[4])) {
        const b = z[3] ? number(z[3]) : NaN, a = number(z[2]), was = r; r = z[4]; const x = tryUnit();
        if (x || !z[4].trim() || (vn && z[4].length < 14)) { o.a = Number.isNaN(b) || b < a ? a : (a + b) / 2; if (x) { un = x.u; const after = ' ' + fold(x.rest) + ' '; if (BIG.test(after) || /(^|\s)(lớn|to)(\s|$)/.test(x.rest)) factor = 1.3; else if (SMALL.test(after) || /nhỏ/.test(x.rest)) factor = .7; } r = z[1]; } else r = was;
      } else if (vn) { const q = /^(.{2,}?)[\s:,\-]+(một ít|1 ít|ít|một chút|chút|nửa|một|vừa ăn|vừa đủ|tùy thích)\s*(\S*)$/i.exec(r); if (q) { r = q[1]; if (/nửa|^một$/i.test(q[2])) { o.a = /nửa/i.test(q[2]) ? .5 : 1; const x = takeUnit(q[3], true); if (x) un = x.u; } } }
    }
    // What is left is the food. Everything after a comma is a remark, unless the food only comes there.
    r = r.replace(PREP, '').replace(/^(?:van|von|de|d'|of|the|het|la|le|les|l')\s+/i, '').trim();
    const cut = q => q.split(/,|;|\s-\s|\s\+\s|\s(?:ou|oder|or|hoặc|dont|waarvan)\s|\s\/\s|:\s|\s(?:om te|om in|pour la|pour le|pour les|pour l'|for the|to serve|zum|để|cho)\s/i), all = cut(r).map(x => x.trim()).filter(x => /\p{L}{2}/u.test(x));
    let name = all[0] || r, hit = null;
    for (const p of all.slice(0, 3)) { const h = Words.find(p); if (h && (h.sure || !hit)) { hit = h; name = p; if (h.sure) break; } if (hit && !h) break; }
    if (hit && hit.rest.length) { const w = Words.find(r); if (w && w.sure) hit = w; }
    { const ofs = /^(.+?)\s+of\s+(.+)$/i.exec(name); if (ofs && !vn) { const a = Words.find(ofs[1]), b = Words.find(ofs[2]); if (a && a.sure) { hit = a; name = ofs[1]; } else if (b && b.sure) { hit = b; name = ofs[2]; } } }
    // A weight further on: '1 ui, circa 150 g'
    if (!hard && un === null && o.a !== null) { const w = weightOf(r); if (w) hard = {v: w.v, each: /van|de|à|von/.test(r.slice(0, r.indexOf(w.m)).slice(-6)), metric: true}; }
    { const z = ' ' + (vn ? r.toLowerCase() : fold(name)) + ' '; if (factor === 1 && (!un || un.pc === 'piece')) factor = BIG.test(z) && !(vn && !/lớn|to/.test(z)) ? 1.3 : SMALL.test(z) ? .7 : 1; }
    const clean = (vn ? name : fold(name)).replace(/[^\p{L}\p{N}%' -]/gu, ' ').split(/\s+/).filter(w => w && !Words.SKIP[fold(w)] && !/^\d+([.,]\d+)?$/.test(w)).join(' ').trim() || name;
    o.en = hit ? hit.en : ''; o.id = hit ? hit.id : ''; o.eat = hit ? hit.eat : ''; o.sure = !!(hit && hit.sure); o.say = clean; o.q = hit && hit.sure ? hit.en : clean; o.each = hit ? hit.pc : 0; o.x = /egg/.test(o.en) ? 1 : factor;
    if (un) { o.u = un.n; ['g', 'ml', 'pc', 'big'].forEach(k => { if (un[k]) o[k] = un[k]; }); if (un.x) { o.a *= un.x; } if (un.g || un.ml) o.x = /heap|1\.3/.test(String(factor)) && un.ml ? 1.3 : 1; if (un.can) o.can = 1; }
    if (little) o.little = true; if (hard) { o.hard = hard.v; o.per = hard.each; o.hardMl = !!hard.ml; }
    return o;
  }
  // A line that is not an ingredient: 'Voor de saus:', '4 personen', 'Bereiding'
  const isHead = t => { const s = String(t).trim(), f = fold(s); if (!/\p{L}{2}/u.test(s)) return true; if (/^\d+(\s*(-|à|tot|to)\s*\d+)?\s*(p\.?|pers\.?|personen|personnes?|people|person|servings?|porties|portions?|stuks|người|người ăn|phần|phần ăn|portionen)\.?$/i.test(s)) return true; if (/^(serves|voor|pour|for|makes|yields?|fur|cho|khau phan)\s*:?\s*\d+\s*(-\s*\d+)?\s*(\p{L}+)?(\s+\p{L}+)?$/u.test(f)) return true;
    if (/:\s*$/.test(s) && !/\d/.test(s)) return true; if (/^(tham khao|xem them|lees ook|bekijk ook|a lire aussi|voir aussi|read more|see also|also read|siehe auch)\b/.test(f)) return true; if (!/\d/.test(s) && s.split(' ').length < 7 && (/^(voor (de|het|een|op|bij)|pour (la|le|les|l'|un|une)|for (the|a)|fur (die|den|das)|phan) /.test(f) || (/^(garnituur|garniture|topping|marinade|sauce|dressing|vinaigrette|extra|also needed|verder|daarnaast|ook nodig)\b/.test(f) && !Words.find(s)))) return true;
    return HEAD.test(s) || (STOP.test(s) && s.split(' ').length < 5); };
  // How much that is, for this food. units: [[name, grams]]. meal: it is about something eaten, not a recipe.
  // {a, u, w: grams each, g: together, sure}
  function weigh(o, name, units, meal) {
    const n = (o.en || '') + ' ' + fold(o.say || '') + ' ' + fold(name || ''), un = (units || []).filter(x => x[0] !== 'g' && x[0] !== 'ml'), find = re => { const x = un.find(y => re.test(fold(y[0]))); return x && x[1]; }, a = o.a === null || o.a === undefined ? 1 : o.a, k = o.x || 1;
    const out = (w, sure, u, q) => { w = Math.round(w * 100) / 100 || .1; const m = q === undefined ? a : q; return {a: m, u: u || o.u || 'piece', w: w, g: m * w, sure: sure !== false && !o.few}; };
    const each = o.each || table(PIECE, n, 0), dens = table(DENS, n, 1);
    if (o.hard) { const v = o.hardMl ? o.hard * dens : o.hard; if (o.g) return out(v, true, 'g', 1); if (o.ml) return out(v / a, true); if (o.a === null) return out(1, true, 'g', v); const typ = (o.can ? 300 : each || v / a) * a, per = o.per || o.can || Math.abs(Math.log(v * a / typ)) < Math.abs(Math.log(v / typ)); return out(per ? v : v / a, true, o.u || 'piece'); }
    if (o.g) return o.u === 'pinch' ? out(o.g, true) : {a: a * o.g, u: 'g', w: 1, g: a * o.g, sure: true};
    if (o.pc === 'bowl' && (meal || !o.ml)) { const v = find(/bowl/) || table(BOWL, n, 300); return out(o.big && !find(/bowl/) ? Math.max(v, 400) : v, !!find(/bowl/), 'bowl'); }
    if (o.ml) return o.u === 'ml' ? (dens > .96 && dens < 1.06 ? {a: a * o.ml, u: 'ml', w: 1, g: a * o.ml, sure: true} : out(dens, true, 'ml', a * o.ml)) : out(o.ml * dens * (k > 1 ? k : 1), true);
    if (o.little || (o.a === null && !o.pc)) {
      if (meal) { const x = table(TAKE, n, 0); if (!o.little && un[0] && !x && !each) return out(un[0][1], false, un[0][0], 1); return o.little ? out((x || 30) / 3, false, 'portion', 1) : /bread|egg|apple|banana|orange|pear|kiwi|roll|croissant|sausage|peach|mandarin|burger|tortilla/.test(n) && each ? out(each, false, 'piece', 1) : out(x || each || 150, false, 'portion', 1); }
      if (o.little) return out(/salt|pepper|spice|powder|cinnamon|nutmeg/.test(n) ? .5 : /oil|butter|cream|milk|sauce|flour|sugar/.test(n) ? 10 : /parsley|coriander|basil|chives|mint/.test(n) ? 5 : 15, false, 'little', 1);
      const x = /water/.test(n) && /\bwater/.test(o.en) ? 1 : /salt|pepper black|powder|cumin|nutmeg|cinnamon|spice|oregano|thyme|saffron|bay/.test(n) ? 1 : /parsley|coriander|basil|chives|mint|dill|rosemary|chervil|scallion/.test(n) ? 5 : /oil|butter|margarine|flour|sugar|sauce|mustard|vinegar|mayonnaise|ketchup|honey|crumb|sesame/.test(n) ? 10 : /lettuce|arugula|cress/.test(n) ? 50 : each || 100; return out(x, false, /salt|pepper|spice/.test(n) ? 'pinch' : 'some', 1);
    }
    switch (o.pc) {
      case 'clove': return out(/garlic/.test(n) ? 4 * k : /cloves/.test(n) ? .1 : each || 4, true);
      case 'slice': return out(find(/^slice$|slice\b(?!.*(thin|thick|large|small))|tranche/) && !/bread|cheese|ham|tomato/.test(n) ? find(/slice/) : table(SLICE, n, 30), true);
      case 'sprig': return /garlic/.test(n) ? out(4, true, 'clove') : out(table(SPRIG, n, 2) * k, true, /celery|lemon grass|leek|cinnamon|vanilla|butter|carrot/.test(n) ? 'stick' : 'sprig');
      case 'leaf': return out(/gelatin/.test(n) ? 2 : /bay/.test(n) ? .3 : /cabbage/.test(n) ? 40 : /lettuce/.test(n) ? 15 : /mint|basil|sage|lime/.test(n) ? .4 : /pastry|dough|pasta|phyllo/.test(n) ? 19 : /rice paper/.test(n) ? 8 : 1, true);
      case 'sachet': return out(/yeast/.test(n) ? 7 : /baking/.test(n) ? 12 : /vanilla|sugar/.test(n) ? 8 : table(PACK, n, 10), true);
      case 'pack': return out(/yeast|baking|vanilla|saffron/.test(n) ? table(PACK, n, 10) : find(/pack|bag/) || table(PACK, n, 200), /puff|pie crust|butter|yeast|baking|vanilla/.test(n));
      case 'can': case 'jar': return out(/yogurt/.test(n) ? 125 : table(CAN, n, 400), /tuna|tomato|corn|chickpea|bean|coconut|beer|cola|yogurt/.test(n));
      case 'cube': return out(table(CUBE, n, 10), true); case 'knob': return out(table(KNOB, n, 15), true); case 'handful': return out(table(HANDFUL, n, 30), false); case 'bunch': return out(table(BUNCH, n, 40), false);
      case 'cm': return out(/ginger|galangal|turmeric/.test(n) ? 5 : /cinnamon/.test(n) ? .5 : /leek/.test(n) ? 8 : /cucumber/.test(n) ? 10 : 5, false);
      case 'plate': return out(find(/plate|portion/) || table(PLATE, n, 350), !!find(/plate|portion/)); case 'bottle': return out(/beer|cola|lemonade/.test(n) ? 330 : 750, false); case 'portion': return out(find(/portion|serving|plate|bowl/) || table(TAKE, n, 0) || (un[0] ? un[0][1] : 150), !!find(/portion|serving|plate|bowl/));
    }
    // A bulb of garlic is not one clove
    if (o.pc === 'piece' && /garlic/.test(n) && /củ|bol|kop|tete|knolle|bulb|head/.test(fold(o.text) + ' ' + o.text)) return out(40, true, 'bulb');
    if (o.pc === 'piece' && /ginger|galangal|turmeric/.test(n)) return out((/củ/.test(o.text) ? 60 : 15) * k, false);
    if (o.pc === 'piece' && /tofu/.test(n)) return out(find(/block|bìa/) || 200, false);
    const own = find(/^(1 )?(medium|whole|piece|item|each|fruit|egg|stuk)|medium\b|piece/); return out((each || own || (un[0] ? un[0][1] : 100)) * k, !!(each || own));
  }
  const grams = (o, name, units) => weigh(o, name, units).g;

  // 'two eggs, 1 slice of bread and 200 ml milk' -> lines
  const SPLIT = /\n|;|\+|,(?!\d)|\s(?:and|with|en|et|und|met|avec|mit|plus|dan|then|puis|và|với|cùng|kèm)\s/i, INTRO = /^(?:i (?:had|ate|drank)|had|ik (?:at|dronk|heb)|gegeten|j'ai (?:mang[ée]|bu)|ich habe?|heute|vandaag|today|for (?:breakfast|lunch|dinner)|als ontbijt|tôi (?:ăn|uống)|(?:sáng|trưa|tối)(?: nay)?(?: ăn)?|ăn)\s*:?\s+/i;
  function meal(t) {
    let s = String(t).normalize('NFC').replace(/\b(\d+),(\d+)\b/g, '$1.$2').replace(INTRO, '').replace(INTRO, '').replace(/[.!]\s*$/, ''); const out = [];
    s.split(/\n|;|\+|,(?!\d)/).forEach(p => {
      p = p.trim().replace(/^(?:and|en|et|und|và|then|dan)\s+/i, ''); if (!p) return;
      // 'peper en zout' stays together, 'brood met kaas' does not
      const l = p.split(SPLIT).map(x => x.trim()).filter(Boolean); if (l.length > 1 && Words.english(line(p).say) && Words.find(p) && Words.find(p).sure && Words.find(p).en !== (Words.find(l[0]) || {}).en) { out.push(p); return; } out.push(...l);
    });
    return out.map(x => x.replace(/^(?:some|also|ook|aussi|auch)\s+(?=\S)/i, '').trim()).filter(x => /\p{L}{2}/u.test(x)).map(line);
  }

  // ------------------------------------------------------------ a recipe from a page
  // Text of an element with a space between its parts: '<span>200</span><span>g</span>bloem' must not become '200gbloem'.
  const BAD = {SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, BUTTON: 1, SVG: 1, svg: 1, SELECT: 1}, txt = e => { let s = ''; const go = n => { for (const c of n.childNodes) { if (c.nodeType === 3) s += c.nodeValue; else if (c.nodeType === 1 && !BAD[c.nodeName]) { const sup = /^(SUP|SUB|B|I|EM|STRONG|A|MARK)$/.test(c.nodeName); if (!sup) s += ' '; go(c); if (!sup) s += ' '; } } }; go(e); return s.replace(/\s+/g, ' ').replace(/ ([,;.)])/g, '$1').trim(); };
  const strip = h => { const d = new DOMParser().parseFromString('<body>' + h, 'text/html'), a = txt(d.body); return /&(#?\w+);/.test(a) ? txt(new DOMParser().parseFromString('<body>' + a, 'text/html').body) : a; };
  const servings = t => { const s = (Array.isArray(t) ? t.join(' ') : typeof t === 'object' && t ? String(t.value || t.name || '') : String(t || '')), m = /(\d+)(?:\s*(?:-|–|à|tot|to)\s*(\d+))?/.exec(s); return m ? Math.min(100, Math.max(1, Number(m[1]))) : 0; };
  const HEAD = /^(?:\d{1,2}\s*[.):]?\s*)?(?:de |les |the |die )?(ingredi[eë]nten(?:lijst)?|ingredi[eë]nt|ingr[eé]dients?|zutaten(?:liste)?|nguy[eê]n (?:v[aậ]t )?li[eệ]u|chu[aẩ]n b[iị]|dit heb je nodig|wat heb je nodig|wat je nodig hebt|benodigdheden|boodschappenlijst(?:je)?|shopping list|you will need|what you need|il vous faut|vous aurez besoin)\b(?!.*:\s*\d[^:]*(?:,|\d ?(?:g|ml|kg|dl)\b)).{0,42}$/i;
  const STOP = /^(?:\d{1,2}\s*[.):]?\s*)?(?:de |la |les |the )?(bereiding(?:swijze)?|werkwijze|instructies|pr[eé]paration|[eé]tapes?|instructions?|method|methode|directions|zubereitung|anleitung|c[aá]ch (?:l[aà]m|n[aấ]u|ch[eế] bi[eế]n|th[uự]c hi[eệ]n)|c[aá]c b[uư][oớ]c|h[uư][oớ]ng d[aẫ]n|b[uư][oớ]c ?\d+|s[oơ] ch[eế]|zo maak je|aan de slag|how to make|steps?|stap(?:pen)? ?\d*|voedingswaarden?|nutrition|valeurs nutritionnelles|reacties|commentaires|comments|bình luận|gerelateerd|tips?|astuces?|r[eé]alisation|d[eé]roul[eé])(?=$|[\s:.!?(])/i;
  const AMOUNT = /(^|\s)([\d½¼¾⅓⅔⅛]|een |un |une |ein |eine |a |snuf|pinc|scheut|prise|một |nửa |1\/2)/i, SERV = /(\d+)(?:\s*(?:-|–|à|tot)\s*\d+)?\s*(?:personen|personnes?|pers\b|people|servings?|porties|portions?|portionen|người|phần|khẩu phần)|(?:serves|voor|pour|cho|für|yields?|makes)\s*:?\s*(\d+)/i;
  const recipeIn = (j, out, deep) => { if (!j || typeof j !== 'object' || deep > 7) return; if (Array.isArray(j)) { j.forEach(x => recipeIn(x, out, deep + 1)); return; } if ([].concat(j['@type'] || []).some(t => /(^|\/)recipe$/i.test(String(t))) && (j.recipeIngredient || j.ingredients)) out.push(j); for (const k in j) if (j[k] && typeof j[k] === 'object' && !/^(review|comment|author|video|image|recipeInstructions)$/.test(k)) recipeIn(j[k], out, deep + 1); };
  const one = x => { if (x && typeof x === 'object') { const a = x.amount || x.quantity || x.value || (x.requiredQuantity && (x.requiredQuantity.value || x.requiredQuantity)) || '', q = typeof a === 'object' ? [a.value, a.unitText || a.unit].filter(Boolean).join(' ') : a; return strip([q, x.unitText || x.unit || '', x.name || x.text || x.item || x.ingredient || ''].join(' ')); } return strip(String(x)); };
  function lines(l) { let a = [].concat(l || []); if (a.length === 1 && Array.isArray(a[0])) a = a[0]; a = a.map(x => (typeof x === 'string' && /<(br|li|p)\b|\n/i.test(x) ? x.split(/<(?:br|\/li|\/p)[^>]*>|\n/i) : [x])); let r = [].concat(...a).map(one).filter(x => x && !/^(undefined|null)$/.test(x)); if (r.length === 1 && r[0].length > 50 && /,|•|;/.test(r[0])) r = r[0].split(/\s*[•;]\s*|,\s*(?=\d|½|¼|een |un |une |a )/).map(x => x.trim()).filter(Boolean); return r; }
  const tidy = l => l.map(x => x.replace(/\s+/g, ' ').trim()).filter((x, i, a) => x.length > 1 && x.length < 220 && a.indexOf(x) === i && !isHead(x)).slice(0, 60);
  function page(html, url) {
    const d = new DOMParser().parseFromString(html, 'text/html'), out = {n: '', serv: 0, l: [], url: url, kcal: 0}, q = s => { const e = d.querySelector(s); return e ? (e.getAttribute('content') || txt(e)).trim() : ''; }, title = () => (q('h1') || q('meta[property="og:title"]') || q('title')).split(/ [|–—] | - (?=[^-]*$)/)[0].trim().slice(0, 90);
    const found = [];
    for (const s of d.querySelectorAll('script[type*="ld+json" i]')) {
      const raw = s.textContent.replace(/^\s*(?:<!--|\/\*\s*<!\[CDATA\[\s*\*\/|\/\/\s*<!\[CDATA\[|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\s*\]\]>\s*\*\/|\/\/\s*\]\]>|\]\]>)\s*$/, '').replace(/[\u0000-\u001f]+/g, ' ').trim().replace(/;$/, ''); let j = null;
      try { j = JSON.parse(raw); } catch (e) { try { j = JSON.parse(raw.replace(/,\s*([\]}])/g, '$1')); } catch (e2) { const m = /"(?:recipeIngredient|ingredients)"\s*:\s*(\[[^\]]*\])/.exec(raw); if (m) { try { j = {'@type': 'Recipe', recipeIngredient: JSON.parse(m[1].replace(/,\s*\]/, ']')), recipeYield: (/"recipeYield"\s*:\s*"?([^",}]+)/.exec(raw) || [])[1], name: (/"@type"\s*:\s*"Recipe"[^}]*?"name"\s*:\s*"([^"]+)"/.exec(raw) || [])[1]}; } catch (e3) { /* nothing to read here */ } } } }
      if (j) recipeIn(j, found, 0);
    }
    const best = found.map(r => [r, tidy(lines(r.recipeIngredient || r.ingredients))]).sort((a, b) => b[1].length - a[1].length)[0];
    if (best && best[1].length > 1) { const r = best[0]; out.n = (strip(String(r.name || '')) || title()).slice(0, 90); out.serv = servings(r.recipeYield || r.yield); out.l = best[1]; const k = r.nutrition && /(\d+(?:[.,]\d+)?)/.exec(String(r.nutrition.calories || '')); if (k) out.kcal = /kj/i.test(String(r.nutrition.calories)) && !/k?cal/i.test(String(r.nutrition.calories)) ? Math.round(number(k[1]) / 4.184) : Math.round(number(k[1])); if (!out.serv) { const y = SERV.exec(d.body ? txt(d.body).slice(0, 6000) : ''); if (y) out.serv = servings(y[1] || y[2]); } return out; }
    out.n = title(); const texts = l => [...l].filter(e => !e.querySelector('li, tr')).map(txt).filter(x => x.length > 1 && x.length < 160), good = l => l.filter(x => AMOUNT.test(' ' + x) || (Words.find(x) || {}).sure).length;
    const ye = d.querySelector('[itemprop="recipeYield"], [property="recipeYield"], [class*="serving" i][class*="value" i], input[name*="serving" i], input[name*="person" i]'), y = ye && servings(ye.getAttribute('content') || ye.value || txt(ye)); if (y) out.serv = y; else { const m = SERV.exec(d.body ? txt(d.body) : ''); if (m) out.serv = servings(m[1] || m[2]); }
    let l = texts(d.querySelectorAll('[itemprop="recipeIngredient"], [itemprop="ingredients"], [property="recipeIngredient"], [property="ingredients"], [property="v:ingredient"], .p-ingredient'));
    if (l.length < 2) {
      const inside = e => { let r = texts(e.querySelectorAll('li, tr')); if (r.length < 2) r = texts(e.querySelectorAll('p, dd, label')); if (r.length < 2) r = texts([...e.children].filter(c => /^(DIV|SPAN)$/.test(c.nodeName))); if (r.length < 2) r = e.innerHTML.split(/<br[^>]*>/i).map(strip).filter(x => x.length > 1 && x.length < 160); return r; };
      const boxes = [...d.querySelectorAll('[class*="ingredi" i], [id*="ingredi" i], [data-testid*="ingredi" i], [class*="zutat" i], [class*="nguyen-lieu" i], [id*="nguyen-lieu" i]')].map(e => { const r = tidy(inside(e)); return [r, good(r), r.length]; }).filter(x => x[2] > 1 && x[1] >= x[2] * .5).sort((a, b) => b[1] - a[1] || a[2] - b[2])[0]; if (boxes) l = boxes[0];
    }
    if (l.length < 2) for (const h of [...d.querySelectorAll('h1, h2, h3, h4, h5, h6, strong, b, p, span, div, dt')].filter(e => { const t = e.children.length < 3 ? txt(e) : ''; return t.length < 70 && HEAD.test(t); })) {
      // Everything after the heading, up to the method.
      const all = [...d.body.querySelectorAll('h1, h2, h3, h4, h5, h6, li, p, td, dd, div, span')], got = []; let i = all.indexOf(h); if (i < 0) i = all.findIndex(e => h.contains(e) || e.contains(h)); for (i++; i < all.length && got.length < 60; i++) { const e = all[i]; if (h.contains(e) || e.contains(h)) continue; const inner = [...e.children].some(c => /^(LI|P|DIV|UL|OL|TABLE|H\d)$/.test(c.nodeName)); if (inner) continue; if (e.nodeName === 'SPAN' && e.closest('li, p, td, dd')) continue; const parts = e.innerHTML.split(/<br[^>]*>/i).map(strip).filter(Boolean); if (parts.some(t => STOP.test(t) && t.length < 60)) break; if (/^H[1-3]$/.test(e.nodeName) && got.length > 1 && !isHead(parts[0] || '') && !/^(voor|pour|for|für|phần)/i.test(parts[0] || '')) break; parts.forEach(t => { if (t.length < 160) got.push(t); }); }
      const g = tidy(got); if (g.length > 1 && good(g) >= g.length * .5) { l = g; break; }
    }
    out.l = tidy(l); if (out.l.length < 2 && d.body) { const p = [...d.body.querySelectorAll('h1,h2,h3,h4,li,p,td,dt,dd,div')].filter(e => ![...e.children].some(c => /^(LI|P|DIV|UL|OL|H\d|TABLE|DL)$/.test(c.nodeName))).map(e => e.innerHTML.split(/<br[^>]*>/i).map(strip).join('\n')).join('\n'), x = list(p); if (x.l.length > 1 && x.head) out.l = x.l; }
    if (out.l.length < 2) out.l = []; return out;
  }
  // Pasted text: the ingredients between their heading and the method, or simply every line that looks like one.
  function list(t) {
    const all = String(t).normalize('NFC').split(/\r?\n|\s*•\s*|\s+·\s+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); let a = all.findIndex(x => HEAD.test(x)), l = a >= 0 ? all.slice(a + 1) : all.slice(), name = '';
    // 'Ingrediënten: 200 g bloem, 2 eieren' on one line
    if (a < 0) { const i = all.findIndex(x => /^(ingredi[eë]nten|ingr[eé]dients?|zutaten|nguy[eê]n li[eệ]u)[^:]{0,20}:\s*\S/i.test(x)); if (i >= 0) { a = i; l = [all[i].replace(/^[^:]+:\s*/, '')].concat(all.slice(i + 1)); } }
    const z = l.findIndex(x => STOP.test(x) && x.length < 60); if (z > 0) l = l.slice(0, z);
    if (a > 0) name = all.slice(0, a).find(x => !AMOUNT.test(' ' + x) && x.length < 90 && !isHead(x)) || ''; else if (a < 0 && l.length > 2 && l[0].length < 70 && !AMOUNT.test(' ' + l[0]) && !(Words.find(l[0]) || {}).sure && !isHead(l[0])) { name = l[0]; l = l.slice(1); }
    if (l.length === 1 && l[0].length > 20) l = l[0].split(/;|,\s*(?=\d|½|¼|een |un |une |a |\p{L})/u).map(x => x.trim());
    const y = all.map(x => (x.length < 90 ? SERV.exec(x) : null)).find(Boolean);
    l = l.filter(x => x.length < 140 && !(/^\d+\s*[.)]\s+\p{L}/u.test(x) && x.length > 32) && !(x.split(' ').length > 16) && !/^https?:/.test(x));
    return {n: name.slice(0, 90), serv: y ? servings(y[1] || y[2]) : 0, l: tidy(l), head: a >= 0};
  }

  // ------------------------------------------------------------ a nutrition label: text in Dutch, French, German, English or Vietnamese
  const LAB = [['trans', /trans[ -]?(fat|vet|fett|fatty)|acides gras trans|\btrans\b|chat beo chuyen hoa|chuyen hoa/], ['mono', /mono ?-? ?(on|in|un)?-?(verzadigd|satur|gesatt)\w*|einfach ungesatt\w*|khong bao hoa don/], ['pufa', /(poly|meervoudig|mehrfach) ?-? ?(on|in|un)?-?(verzadigd|satur|gesatt)\w*|khong bao hoa da/], ['sat', /(?<!on)verzadigd\w*|verzadlgd\w*|(?<!in|un)satur\w*( fat\b)?|(?<!un)gesat+igt\w*|(chat beo )?bao hoa/],
    ['chol', /cholest\w*/], ['fat', /\b(totaal vet|vet|vetten|vette|fett|fette|total fat|fats?|matieres? grasses?|graisses|lipides?|chat beo|tong chat beo|grasas|lipid)\b/], ['adds', /(added|toegevoegde|ajoutes) (sugars?|suikers?|sucres?)|duong bo sung|incl\w*\.? \S+ ?g? added sugars?/], ['poly', /polyol\w*|mehrwertige alkohole/], ['sugar', /suikers?|sulkers|sucres?|zucker|sugars?|(?<!dinh |bot )\bduong\b/], ['starch', /zetmeel|amidon|\bstarke\b|starch/], ['carb', /koolhydra\w*|koolhyd\w*|glucides?|kohlenhydrat\w*|carbohydra\w*|hydrates de carbone|\bcarbs?\b|bot duong|cacbo\w*|carbon ?hydrat\w*|tinh bot|gluxit/],
    ['fib', /voedingsvezels?|vezels?|fibres?( alimentaires?)?|ballaststoffe?|(dietary )?fib(er|re)|chat xo/], ['prot', /e[il1]w[il1]t\w*|prote\w*|eiweiss\w*|chat dam|\bdam\b/], ['salt', /\b(zout|sel|salz|salt|muoi)\b/], ['na', /natrium|sodium|\bnatri\b/], ['ca', /calcium|kalzium|canxi/], ['fe', /\b(ijzer|iron|eisen|sat)\b(?= *\d)|\bfer\b/], ['k', /kalium|potassium|\bkali\b/], ['mg', /magnesium|magie\b/], ['vitd', /vit\w*\.? ?d3?\b/], ['vitc', /vit\w*\.? ?c\b/], ['kcal', /energ\w*|brennwert|nang luong|calories?(?! from)|valeur energetique|calo\b/]];
  const SCALE = {vitd: {ug: 1, mg: 1000}, na: {mg: 1, g: 1000}, chol: {mg: 1, g: 1000}, ca: {mg: 1, g: 1000}, fe: {mg: 1}, k: {mg: 1, g: 1000}, mg: {mg: 1}, vitc: {mg: 1, g: 1000}}, MG = ['na', 'chol', 'ca', 'fe', 'k', 'mg', 'vitc'];
  function label(text) {
    const o = {}, lines = String(text).split(/\r?\n/).map(x => fold(x).replace(/[µμ]g|\bmcg\b/g, 'ug').replace(/[|=_~{}[\]]/g, ' ').replace(/\bo[.,](\d)/g, '0.$1').replace(/(\d)[.,]o\b/g, '$1.0').replace(/\b[li][.,](\d)/g, '1.$1').replace(/(\d)[li](?=[.,]?\d|\s*g\b)/g, '$11').replace(/(\d)\s+[,.]\s*(\d)/g, '$1.$2').replace(/(\d)[,.]\s(\d)(?=\s*g\b)/g, '$1.$2').replace(/(\d),(\d)/g, '$1.$2').replace(/(\d) (\d{3})(?= ?kj)/g, '$1$2').replace(/(\d{3})1cal/g, '$1kcal').replace(/k[ce]a[li1]\b/g, 'kcal').replace(/\bk[3j]\b/g, 'kj').replace(/(\d)\s*k[3j]\b/g, '$1 kj').replace(/ +/g, ' ').trim()).filter(Boolean);
    const all = lines.join('\n'), nums = s => [...s.replace(/\b(?:per|par|pro|je|pour|trong|voor)?\s*\/?\s*100 ?(?:g|ml|gr)\b/g, ' ').matchAll(/(<\s*)?(\d+(?:\.\d+)?)\s*(kcal|kj|cal|mg|ug|g|%|9)?(?![a-z0-9])/g)].map(m => ({v: Number(m[2]), u: m[3] || ''}));
    // What the columns are: per 100 comes first on European labels, but not always.
    const P100 = /100 ?(g|ml|gr)\b/, PP = /(?:portie|portion|serving|khau phan|glas|verre|stuk|\bper\b|\bpar\b|\bpro\b|\bje\b|\bmoi\b)[^0-9\n]{0,16}(\d+(?:\.\d+)?) ?(g|ml|gr)\b/g, mk = [...all.matchAll(PP)].map(m => ({v: Number(m[1]), at: m.index + m[0].length})).filter(x => x.v !== 100 && x.v > 0 && x.v < 1000); { const m = /(?:portie|portion|serving|khau phan)[^\n]{0,30}\((\d+(?:\.\d+)?) ?(g|ml)\)/.exec(all); if (m && Number(m[1]) !== 100) mk.unshift({v: Number(m[1]), at: m.index}); }
    const h100 = all.search(P100), portion = mk.length ? mk[0].v : 0; let col = 0;
    const hl = lines.findIndex(s => P100.test(s)); if (hl >= 0) { const s = lines.slice(Math.max(0, hl - 1), hl + 1).join(' '), i = s.search(P100), p = s.search(/portie|portion|serving|khau phan|per (?!100\b)\d+/), body = lines.slice(hl).some(z => nums(z).filter(x => x.u === 'g').length > 1); if (p >= 0 && p < i && body && !/^\s*(portie|portion|serving)s? ?:? ?\d/.test(s)) col = 1; }
    // A line in pieces: from one nutrient to the next. A name without a number takes the numbers that follow.
    const got = {}; let open = '';
    const put = (k, l) => {
      if (k === 'kcal') { let c = l.filter(x => x.u === 'kcal' || x.u === 'cal'), j = l.filter(x => x.u === 'kj'); if (!c.length && !j.length) { const p = l.filter(x => !x.u || x.u === '9'); if (p.length > 1 && Math.abs(p[0].v / p[1].v - 4.184) < .5) { j = [p[0]]; c = [p[1]]; } else c = p; } if (c.length && got.kcal === undefined) got.kcal = (c[c.length > 1 ? col : 0] || c[0]).v; if (j.length && got.kj === undefined) got.kj = (j[j.length > 1 ? col : 0] || j[0]).v; return c.length + j.length > 0; }
      l = l.filter(x => x.u !== '%' && x.u !== 'kcal' && x.u !== 'kj' && x.u !== 'cal'); if (!l.length) return false; const x = l[l.length > 1 ? Math.min(col, l.length - 1) : 0]; let v = x.v, u = x.u === '9' ? 'g' : x.u, alt = [];
      if (!x.u && /9$/.test(String(v)) && String(v).length > 1) { const w = Number(String(v).slice(0, -1).replace(/\.$/, '')); if (/\.\d+9$/.test(String(v)) || v > 100) { alt.push(v); v = w; } else alt.push(w); }
      if (SCALE[k]) v = v * (SCALE[k][u] || (k === 'na' && !u && v < 5 ? 1000 : 1)); else { if (u === 'mg') v = v / 1000; if (v > 100) v = v / 10; else if (Number.isInteger(v) && v >= 10) alt.push(v / 10); }
      if (got[k] === undefined && (SCALE[k] || v <= 100)) { got[k] = v; if (alt.length) (got.alt = got.alt || {})[k] = alt; } return true;
    };
    lines.forEach(s => {
      if (/calories from|calo tu chat beo|^\W*\d+ ?%? ?(daily|dv)/.test(s)) return; const at = []; LAB.forEach(([k, re]) => { for (const m of s.matchAll(new RegExp(re.source, 'g'))) if (!at.some(x => m.index < x.b && m.index + m[0].length > x.a)) at.push({k: k, a: m.index, b: m.index + m[0].length}); }); at.sort((x, y) => x.a - y.a);
      if (!at.length) { const l = nums(s); if (/\d ?(kcal|kj)\b/.test(s)) put('kcal', l); else if (open && l.length && !P100.test(s) && !/[a-z]{4}/.test(s.replace(/kcal/g, ''))) { if (put(open, l)) open = ''; } return; }
      const lead = nums(s.slice(0, at[0].a)); if (open && lead.length && /^\W*\d/.test(s) && put(open, lead)) open = '';
      at.forEach((x, i) => { const seg = s.slice(x.b, i + 1 < at.length ? at[i + 1].a : s.length), l = nums(seg); if (l.length && put(x.k, l)) open = ''; else open = x.k; });
      if (/\d ?(kcal|kj)\b/.test(s) && got.kcal === undefined) put('kcal', nums(s));
    });
    if (got.kj && (got.kcal === undefined || Math.abs(got.kj / 4.184 - got.kcal) > .15 * got.kcal + 6)) { const c = got.kj / 4.184; got.kcal = got.kcal && Math.abs(got.kcal * 4.184 / 10 - got.kj) < 5 ? got.kcal : Math.round(c); }
    // Where a lost comma or a 'g' read as a 9 is possible, the reading that fits the energy best.
    if (got.alt && got.kcal && got.prot !== undefined && got.carb !== undefined && got.fat !== undefined) { const ks = ['fat', 'carb', 'prot'].filter(k => got.alt[k]), fit = v => Math.abs(9 * v.fat + 4 * v.carb + 4 * v.prot + 2 * (got.fib || 0) - got.kcal), was = {fat: got.fat, carb: got.carb, prot: got.prot}, e = fit(was); if (e > got.kcal * .1 + 6) { let best = null, low = 1e9; const go = (i, v, n) => { if (i === ks.length) { const x = fit(v), score = x + n * got.kcal * .02; if (n < 2 && x < e * .6 && x <= got.kcal * .15 + 10 && v.fat + v.carb + v.prot <= 101 && score < low) { low = score; best = v; } return; } [got[ks[i]]].concat(got.alt[ks[i]]).forEach((a, k) => go(i + 1, Object.assign({}, v, {[ks[i]]: a}), n + (k ? 1 : 0))); }; go(0, was, 0); if (best) Object.assign(got, best); } }
    [['sat', 'fat'], ['sugar', 'carb']].forEach(([a, b]) => { if (got[a] > got[b] + .05 && got.alt && got.alt[a]) { const x = got.alt[a].find(z => z <= got[b]); if (x !== undefined) got[a] = x; } });
    if (got.salt !== undefined && got.na === undefined) got.na = Math.round(got.salt * 400); const only = h100 < 0 && portion > 0; Object.keys(got).forEach(k => { if (k === 'salt' || k === 'kj' || k === 'alt') return; const v = got[k] * (only ? 100 / portion : 1); o[k] = k === 'kcal' || (MG.includes(k) && v > 10) ? Math.round(v) : Math.round(v * 100) / 100; }); if (o.kcal > 950) delete o.kcal;
    o.ml = /100 ?ml/.test(all) || (only && new RegExp('\\b' + String(portion).replace('.', '\\.') + ' ?ml').test(all)); if (portion) o.portion = portion; o.per100 = h100 >= 0 || only; return o;
  }

  // ------------------------------------------------------------ barcodes from a picture, for computers that cannot do it themselves
  const okCode = c => { if (!/^\d{8}$|^\d{12,14}$/.test(c)) return false; const d = c.split('').map(Number), z = d.pop(); let s = 0; d.reverse().forEach((x, i) => { s += x * (i % 2 ? 1 : 3); }); return (10 - s % 10) % 10 === z; };
  const LC = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'], GC = LC.map(x => x.split('').reverse().join('')), FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  // Each digit is seven bars wide. The signal along a line is compared with every digit it could be, which holds up far better
  // against blur and noise than measuring bar widths does.
  const mods = (w, dark) => [].concat(...w.split('').map((n, i) => Array(Number(n)).fill((i + dark) % 2)));
  const shape = m => { const a = []; m.forEach(x => a.push(x, x)); const mean = a.reduce((p, q) => p + q, 0) / a.length, len = Math.hypot(...a.map(x => x - mean)); return a.map(x => (x - mean) / len); };
  const TL = LC.map((w, v) => [v, 'L', shape(mods(w, 0))]), TG = GC.map((w, v) => [v, 'G', shape(mods(w, 0))]), TR = LC.map((w, v) => [v, 'R', shape(mods(w, 1))]), LEFT = TL.concat(TG);
  const at = (s, x) => { const i = x | 0; return i < 0 || i >= s.length - 1 ? s[i < 0 ? 0 : s.length - 1] : s[i] + (s[i + 1] - s[i]) * (x - i); };
  const buf = new Float64Array(14);
  function digit(s, x, mod, set) {
    let v = -1, c = -2, second = -2, name = '', shift = 0;
    for (let o = -2; o <= 2; o++) {
      const from = x + o * mod * .22; let mean = 0; for (let k = 0; k < 14; k++) { buf[k] = -at(s, from + (k + .5) * mod / 2); mean += buf[k]; } mean /= 14; let len = 0; for (let k = 0; k < 14; k++) { buf[k] -= mean; len += buf[k] * buf[k]; } len = Math.sqrt(len); if (len < 20) continue;
      for (const t of set) { let d = 0; const p = t[2]; for (let k = 0; k < 14; k++) d += buf[k] * p[k]; d /= len; if (d > c) { if (t[0] !== v || t[1] !== name) second = c; c = d; v = t[0]; name = t[1]; shift = o * mod * .22; } else if (d > second && (t[0] !== v || t[1] !== name)) second = d; }
    }
    return {v: v, set: name, c: c, gap: c - second, shift: shift};
  }
  // A code between the first dark bar at a and the end of the last one at b. half: 6 (EAN-13) or 4 (EAN-8).
  function between(s, a, b, half) {
    const n = 11 + half * 14, mod = (b - a) / n; if (mod < 1.15) return null;
    // The three guards first: cheap, and most places that are not a barcode fail here.
    let lo = 0, hi = 0; const guard = [[0, 1], [1, 0], [2, 1], [3 + half * 7, 0], [4 + half * 7, 1], [5 + half * 7, 0], [6 + half * 7, 1], [7 + half * 7, 0], [n - 3, 1], [n - 2, 0], [n - 1, 1]];
    let darkest = -1, lightest = 256; for (const [m, d] of guard) { const y = at(s, a + (m + .5) * mod); if (d) { lo += y; darkest = Math.max(darkest, y); } else { hi += y; lightest = Math.min(lightest, y); } }
    if (hi / 5 - lo / 6 < 22 || darkest > lightest + (hi / 5 - lo / 6) * .25) return null;
    let code = '', pat = '', sum = 0, low = 1, gaps = 0, weak = 1, drift = 0;
    for (let k = 0; k < half * 2; k++) {
      const x = a + (3 + k * 7 + (k >= half ? 5 : 0)) * mod + drift, d = digit(s, x, mod, k >= half ? TR : half === 6 ? LEFT : TL);
      if (d.c < .62 || d.gap < .015) return null;
      code += d.v; if (k < half) pat += d.set; sum += d.c; low = Math.min(low, d.c); gaps += d.gap; weak = Math.min(weak, d.gap); drift = (k === half - 1 ? 0 : drift + d.shift * .5);
    }
    const q = sum / (half * 2); if (q < .8 || gaps / (half * 2) < .09) return null;
    if (half === 6) { const f = FIRST.indexOf(pat); if (f < 0) return null; code = f + code; }
    return okCode(code) ? {c: code, q: q + Math.min(.1, weak)} : null;
  }
  // One line of the picture: where could a code start and stop, and what is between.
  function along(s) {
    const n = s.length, w = Math.max(10, Math.round(n / 22)), mx = new Float32Array(n), mn = new Float32Array(n);
    for (let x = 0; x < n; x += 4) { let lo = 255, hi = 0; for (let j = Math.max(0, x - w), e = Math.min(n - 1, x + w); j <= e; j += 2) { const y = s[j]; if (y < lo) lo = y; if (y > hi) hi = y; } for (let j = x; j < x + 4 && j < n; j++) { mn[j] = lo; mx[j] = hi; } }
    // Edges, to a fraction of a pixel. Even places: dark starts; odd places: dark ends.
    const edges = []; let dark = false;
    for (let x = 0; x < n; x++) { const t = (mx[x] + mn[x]) / 2, now = mx[x] - mn[x] >= 28 && s[x] < t; if (now !== dark) { const p = x ? s[x - 1] : s[0], f = p === s[x] ? .5 : Math.max(0, Math.min(1, (p - t) / (p - s[x]))); edges.push(x ? x - 1 + f + .5 : 0); dark = now; } }
    if (dark) edges.push(n);
    const starts = [], ends = [];
    for (let i = 0; i + 1 < edges.length; i += 2) { const width = edges[i + 1] - edges[i], before = edges[i] - (i ? edges[i - 1] : -1e4), after = (i + 2 < edges.length ? edges[i + 2] : 1e4) - edges[i + 1]; if (before > width * 3) starts.push([edges[i], width, before]); if (after > width * 3) ends.push([edges[i + 1], width, after]); }
    const out = [];
    for (const [a, wa, qa] of starts) for (const [b, wb, qb] of ends) {
      if (b - a < 75) continue;
      for (const half of [6, 4]) {
        const mod = (b - a) / (11 + half * 14); if (mod < 1.15 || wa > mod * 2.3 || wb > mod * 2.3 || wa < mod * .3 || wb < mod * .3 || qa < mod * 4.5 || qb < mod * 4.5) continue;
        // A blurred edge can sit a little off: nudge it until the code reads.
        for (const [da, db] of [[0, 0], [.3, -.3], [-.3, .3], [.3, .3], [-.3, -.3]]) { const r = between(s, a + da * mod, b + db * mod, half); if (r) { out.push(r); break; } }
      }
    }
    return out;
  }
  function barcode(img, quick) {   // ImageData; quick: fewer lines, for a live camera
    const {data, width, height} = img, g = new Float32Array(width * height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11;
    const votes = {}, line = new Float32Array(width); let best = '', top = 0, next = 0;
    for (const slope of quick ? [0, .14, -.14] : [0, .14, -.14, .33, -.33]) {
      for (let k = 0; k < (quick ? 13 : 26); k++) {
        const mid = height * (.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (quick ? .055 : .029));
        // A few rows together, along the slope, which takes most of the noise away.
        for (let x = 0; x < width; x++) { let sum = 0, m = 0; for (let d = -3; d <= 3; d += 1.5) { const y = Math.round(mid + d + (x - width / 2) * slope); if (y >= 0 && y < height) { sum += g[y * width + x]; m++; } } line[x] = m ? sum / m : 255; }
        const got = along(line), seen = {};
        got.forEach(r => { if (!seen[r.c]) { seen[r.c] = 1; votes[r.c] = (votes[r.c] || 0) + 1; } });
        if (!got.length) continue;
        const l = Object.entries(votes).sort((a, b) => b[1] - a[1]); best = l[0][0]; top = l[0][1]; next = l[1] ? l[1][1] : 0;
        if (top >= 4 && next === 0) return best;
      }
      if (top >= 3 && top > next * 2) return best;
    }
    return top >= 2 && top > next * 2 ? best : '';
  }
  return {number, line, weigh, grams, isHead, meal, page, list, label, barcode, okCode, servings, LC, GC, FIRST};
})();
