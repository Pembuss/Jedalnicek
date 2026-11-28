/* PeZe – katalóg surovín a ukážkový plán.
   Skutočný jedálniček sa nahráva v aplikácii (Viac → Plán → Importovať) a nie je súčasťou repozitára. */

// Skupiny zámen: P bielkoviny, S sacharidy, Z zelenina, O ostatné (bez zámen)
var GROUPS = { P: 'Bielkoviny', S: 'Sacharidy', Z: 'Zelenina', O: 'Ostatné' };
var SHOP = {
  meat: 'Mäso a ryby', dairy: 'Mliečne výrobky a vajcia', veg: 'Zelenina a ovocie',
  bread: 'Pečivo a prílohy', pantry: 'Špajza', supp: 'Doplnky stravy'
};
var TAGS = { lactose: 'Laktóza', gluten: 'Lepok', egg: 'Vajcia', fish: 'Ryby', soy: 'Sója', meat: 'Mäso' };

// n názov, g skupina, s kategória obchodu, u základná jednotka, ic ilustrácia, t alergény/značky,
// k podskupina (preferované zámeny), gPer gramy na 1 ks/plátok/lyžicu (prepočet jednotiek)
var CAT = {
  napoj:{n:'Proteínový nápoj (NÁPOJ)',g:'O',s:'supp',u:'odmerka',ic:'drink'},
  lecitin:{n:'Lecitín granulovaný',g:'O',s:'supp',u:'lyžica',ic:'jar'},
  olivovy_olej:{n:'Olivový olej',g:'O',s:'pantry',u:'g',ic:'bottle'},
  citronova_stava:{n:'Citrónová šťava',g:'O',s:'pantry',u:'lyžica',ic:'bottle'},

  kuracie_prsia:{n:'Kuracie prsia',g:'P',s:'meat',u:'g',ic:'chicken',t:['meat'],k:'hydina'},
  morcacie_prsia:{n:'Morčacie prsia',g:'P',s:'meat',u:'g',ic:'chicken',t:['meat'],k:'hydina'},
  libove_maso:{n:'Chudé mäso (hydina, hovädzie)',g:'P',s:'meat',u:'g',ic:'chicken',t:['meat'],k:'hydina'},
  kuracia_sunka:{n:'Kuracia šunka',g:'P',s:'meat',u:'g',ic:'ham',t:['meat'],k:'hydina'},
  kuracia_pecen:{n:'Kuracia pečeň',g:'P',s:'meat',u:'g',ic:'ham',t:['meat'],k:'hydina'},
  tuniak:{n:'Tuniak vo vlastnej šťave',g:'P',s:'meat',u:'g',ic:'fish',t:['fish'],k:'ryba'},
  treska:{n:'Treska (filé)',g:'P',s:'meat',u:'g',ic:'fish',t:['fish'],k:'ryba'},
  pangasius:{n:'Pangasius',g:'P',s:'meat',u:'g',ic:'fish',t:['fish'],k:'ryba'},
  losos:{n:'Losos',g:'P',s:'meat',u:'g',ic:'fish',t:['fish'],k:'ryba'},
  sardinky:{n:'Sardinky v paradajkovej omáčke',g:'P',s:'meat',u:'g',ic:'fish',t:['fish'],k:'ryba'},
  vajce:{n:'Vajce',g:'P',s:'dairy',u:'ks',ic:'egg',t:['egg'],k:'vajce',gPer:55},
  tofu:{n:'Tofu',g:'P',s:'dairy',u:'g',ic:'cheese',t:['soy'],k:'rastlinne'},
  socovica:{n:'Šošovica (varená)',g:'P',s:'pantry',u:'g',ic:'bean',k:'rastlinne'},
  fazula:{n:'Fazuľa (varená)',g:'P',s:'pantry',u:'g',ic:'bean',k:'rastlinne'},
  tvaroh:{n:'Tvaroh nízkotučný',g:'P',s:'dairy',u:'g',ic:'yogurt',t:['lactose'],k:'mliecne'},
  cottage:{n:'Cottage cheese',g:'P',s:'dairy',u:'g',ic:'yogurt',t:['lactose'],k:'mliecne'},
  jogurt:{n:'Biely jogurt nízkotučný',g:'P',s:'dairy',u:'g',ic:'yogurt',t:['lactose'],k:'mliecne'},
  smakoun:{n:'Šmakoun (nátierka)',g:'P',s:'dairy',u:'g',ic:'yogurt',t:['lactose'],k:'mliecne'},
  syr_nizkotucny:{n:'Nízkotučný syr',g:'P',s:'dairy',u:'g',ic:'cheese',t:['lactose'],k:'mliecne'},
  mozzarella:{n:'Mozzarella light',g:'P',s:'dairy',u:'g',ic:'cheese',t:['lactose'],k:'mliecne'},
  eidam:{n:'Eidam 20 %',g:'P',s:'dairy',u:'g',ic:'cheese',t:['lactose'],k:'mliecne'},
  taveny_syr:{n:'Tavený syr',g:'P',s:'dairy',u:'ks',ic:'cheese',t:['lactose'],k:'mliecne',gPer:20},

  lamankovy_chlieb:{n:'Lámankový chlieb',g:'S',s:'bread',u:'g',ic:'bread',t:['gluten'],k:'pecivo'},
  celozrnny_chlieb:{n:'Celozrnný chlieb',g:'S',s:'bread',u:'plátok',ic:'bread',t:['gluten'],k:'pecivo',gPer:30},
  celozrnne_pecivo:{n:'Celozrnné pečivo',g:'S',s:'bread',u:'ks',ic:'bread',t:['gluten'],k:'pecivo',gPer:60},
  knackebrot:{n:'Knäckebrot',g:'S',s:'bread',u:'g',ic:'bread',t:['gluten'],k:'pecivo'},
  ryza:{n:'Ryža (varená)',g:'S',s:'bread',u:'g',ic:'bowl',k:'priloha'},
  zemiaky:{n:'Zemiaky',g:'S',s:'veg',u:'g',ic:'potato',k:'priloha'},
  pohanka:{n:'Pohánka (varená)',g:'S',s:'bread',u:'g',ic:'bowl',k:'priloha'},
  cestoviny:{n:'Cestoviny (varené)',g:'S',s:'bread',u:'g',ic:'bowl',t:['gluten'],k:'priloha'},
  ovsene_vlocky:{n:'Ovsené vločky',g:'S',s:'pantry',u:'g',ic:'bowl',t:['gluten'],k:'priloha'},
  ovocie:{n:'Ovocie (podľa výberu)',g:'S',s:'veg',u:'ks',ic:'apple',k:'ovocie',gPer:150},
  jablko:{n:'Jablko',g:'S',s:'veg',u:'ks',ic:'apple',k:'ovocie',gPer:150},
  banan:{n:'Banán',g:'S',s:'veg',u:'ks',ic:'banana',k:'ovocie',gPer:120},
  kompot:{n:'Jahodový kompót',g:'S',s:'pantry',u:'g',ic:'apple',k:'ovocie'},
  horka_cokolada:{n:'Horká čokoláda 75 %',g:'S',s:'pantry',u:'g',ic:'bar',k:'sladke'},

  zelenina:{n:'Zelenina (podľa výberu)',g:'Z',s:'veg',u:'g',ic:'broccoli'},
  rajcina:{n:'Paradajky',g:'Z',s:'veg',u:'g',ic:'tomato'},
  paprika:{n:'Paprika',g:'Z',s:'veg',u:'g',ic:'tomato'},
  cibula:{n:'Cibuľa',g:'Z',s:'veg',u:'g',ic:'broccoli'},
  cesnak:{n:'Cesnak',g:'Z',s:'veg',u:'g',ic:'broccoli'},
  mrkva:{n:'Mrkva',g:'Z',s:'veg',u:'g',ic:'carrot'},
  zampiony:{n:'Šampiňóny',g:'Z',s:'veg',u:'g',ic:'broccoli'},
  pazitka:{n:'Pažítka',g:'Z',s:'veg',u:'g',ic:'broccoli'}
};
var CAT_ORDER = Object.keys(CAT);
var DEFAULT_TIMES = { b:'07:00', s1:'09:30', l:'12:30', s2:'14:00', d:'18:00', n:'21:30' };
var SLOTS = [['b','Raňajky'],['s1','Desiata'],['l','Obed'],['s2','Olovrant'],['d','Večera'],['n','Pred spaním']];
var DAYS = ['Pondelok','Utorok','Streda','Štvrtok','Piatok','Sobota','Nedeľa'];
var DAYS_SHORT = ['Po','Ut','St','Št','Pi','So','Ne'];

// Ukážkový plán (vymyslený, nie je to konkrétny jedálniček). Položka: [surovina, množstvo, voliteľná poznámka]
function _demo() {
  var N = ['napoj',1];
  var mealsA = [
    { b:[N,['vajce',2],['celozrnny_chlieb',2],['zelenina',80]], s1:[N,['jogurt',150],['ovocie',1]],
      l:[N,['kuracie_prsia',130],['ryza',80],['zelenina',100]], s2:[N,['syr_nizkotucny',40],['zelenina',80]],
      d:[N,['tuniak',80],['zelenina',100]], n:[['lecitin',1],['jogurt',140]] },
    { b:[N,['cottage',150],['lamankovy_chlieb',50]], s1:[N,['jogurt',150],['banan',1]],
      l:[N,['morcacie_prsia',130],['zemiaky',150],['zelenina',100]], s2:[N,['tvaroh',100],['zelenina',80]],
      d:[N,['vajce',2],['zelenina',100]], n:[['lecitin',1],['jogurt',140]] }
  ];
  var days = [];
  for (var i = 0; i < 7; i++) {
    var src = mealsA[i % 2], d = {};
    Object.keys(src).forEach(function (k) {
      d[k] = src[k].map(function (it) { return { i: it[0], q: it[1] }; });
    });
    days.push(d);
  }
  return { name: 'Ukážkový plán', version: 1, days: days };
}
var DEMO_PLAN = _demo();
