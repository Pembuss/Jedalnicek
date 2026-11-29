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

/* ---------- Nákupný zoznam: oddelenia a predvyplnený katalóg stálych tovarov ---------- */
// Poradie oddelení je východiskové; každý obchod má vlastné poradie, ktoré si užívateľ upraví.
var SECTIONS = [
  ['ovocie', 'Ovocie a zelenina'], ['pecivo', 'Pečivo'], ['mliecne', 'Mliečne výrobky a vajcia'], ['maso', 'Mäso a údeniny'],
  ['ryby', 'Ryby'], ['mrazene', 'Mrazené'], ['spajza', 'Trvanlivé potraviny'], ['korenie', 'Oleje, korenie, pečenie'],
  ['napoje', 'Nápoje'], ['sladke', 'Sladkosti a snacky'], ['doplnky', 'Doplnky stravy'], ['drogeria', 'Drogéria a hygiena'],
  ['domacnost', 'Domácnosť a čistenie'], ['ine', 'Iné']
];
// [id, názov, oddelenie, ilustrácia, jednotka, bežné množstvo nákupu, súvisiaca surovina z jedálnička, bežný tovar]
var STAPLES = [
  ['banany','Banány','ovocie','banana','kg',1,null,1],['jablka','Jablká','ovocie','apple','kg',1,null,1],['citrony','Citróny','ovocie','lemon','ks',2,null,0],
  ['pomarance','Pomaranče','ovocie','apple','kg',1,null,0],['paradajky','Paradajky','ovocie','tomato','kg',1,'rajcina',1],['uhorky','Uhorky','ovocie','broccoli','ks',2,null,1],
  ['paprika','Paprika','ovocie','tomato','ks',3,'paprika',1],['mrkva','Mrkva','ovocie','carrot','kg',1,'mrkva',1],['zemiaky','Zemiaky','ovocie','potato','kg',2,'zemiaky',1],
  ['cibula','Cibuľa','ovocie','onion','kg',1,'cibula',1],['cesnak','Cesnak','ovocie','onion','ks',1,'cesnak',1],['brokolica','Brokolica','ovocie','broccoli','ks',1,null,0],
  ['salat','Šalát','ovocie','broccoli','ks',1,null,0],['cuketa','Cuketa','ovocie','broccoli','ks',2,null,0],['sampinony','Šampiňóny','ovocie','broccoli','g',250,'zampiony',0],
  ['chlieb_cz','Celozrnný chlieb','pecivo','bread','ks',1,null,1],['chlieb_lam','Lámankový chlieb','pecivo','bread','ks',1,null,0],['rozky','Rožky','pecivo','bread','ks',6,null,0],
  ['knackebrot','Knäckebrot','pecivo','bread','bal',1,'knackebrot',0],
  ['mlieko','Mlieko','mliecne','milk','l',2,null,1],['jogurt','Biely jogurt nízkotučný','mliecne','yogurt','g',500,'jogurt',1],['tvaroh','Tvaroh nízkotučný','mliecne','yogurt','g',250,'tvaroh',0],
  ['cottage','Cottage cheese','mliecne','yogurt','g',200,'cottage',1],['syr_nizk','Nízkotučný syr','mliecne','cheese','g',200,'syr_nizkotucny',1],['eidam','Eidam 20 %','mliecne','cheese','g',200,'eidam',0],
  ['mozzarella','Mozzarella light','mliecne','cheese','g',125,'mozzarella',0],['taveny','Tavený syr','mliecne','cheese','ks',6,'taveny_syr',0],['maslo','Maslo','mliecne','cheese','ks',1,null,1],
  ['smotana','Smotana na varenie','mliecne','milk','ks',1,null,0],['vajcia','Vajcia','mliecne','egg','ks',10,'vajce',1],
  ['kuracie_prsia','Kuracie prsia','maso','chicken','g',1000,'kuracie_prsia',1],['morcacie','Morčacie prsia','maso','chicken','g',500,'morcacie_prsia',0],['mlete','Mleté mäso','maso','ham','g',500,'libove_maso',0],
  ['sunka','Kuracia šunka','maso','ham','g',200,'kuracia_sunka',1],['pecen','Kuracia pečeň','maso','ham','g',300,'kuracia_pecen',0],['salama','Saláma, klobása','maso','ham','g',200,null,0],
  ['tuniak','Tuniak vo vlastnej šťave','ryby','fish','g',160,'tuniak',1],['losos','Losos','ryby','fish','g',300,'losos',0],['treska','Treska (filé)','ryby','fish','g',400,'treska',0],
  ['pangasius','Pangasius','ryby','fish','g',400,'pangasius',0],['sardinky','Sardinky v paradajkovej omáčke','ryby','fish','g',125,'sardinky',0],
  ['mraz_zelenina','Mrazená zelenina','mrazene','frozen','g',450,null,1],['mraz_ovocie','Mrazené ovocie','mrazene','frozen','g',300,null,0],['mraz_ryba','Mrazená ryba','mrazene','frozen','g',400,null,0],
  ['ryza','Ryža','spajza','bowl','kg',1,null,1],['cestoviny','Cestoviny','spajza','pasta','g',500,null,1],['vlocky','Ovsené vločky','spajza','bowl','g',500,'ovsene_vlocky',0],
  ['socovica','Šošovica','spajza','bean','g',500,null,0],['fazula','Fazuľa v konzerve','spajza','can','ks',2,null,0],['pretlak','Paradajkový pretlak','spajza','can','ks',2,null,0],
  ['muka','Múka','spajza','flour','kg',1,null,0],['cukor','Cukor','spajza','flour','kg',1,null,0],['med','Med','spajza','jar','ks',1,null,0],['cerealie','Cereálie, müsli','spajza','bowl','bal',1,null,0],
  ['olivovy','Olivový olej','korenie','bottle','ks',1,'olivovy_olej',1],['repkovy','Repkový olej','korenie','bottle','ks',1,null,0],['ocot','Ocot','korenie','bottle','ks',1,null,0],
  ['sol','Soľ','korenie','jar','ks',1,null,0],['korenie','Korenie (mleté, zmesi)','korenie','jar','ks',1,null,1],['soja','Sójová omáčka','korenie','bottle','ks',1,null,0],
  ['voda','Voda, minerálka','napoje','water','l',6,null,1],['kava','Káva','napoje','coffee','bal',1,null,1],['caj','Čaj','napoje','coffee','bal',1,null,1],['dzus','Džús, nápoje','napoje','bottle','l',2,null,0],
  ['cokolada','Horká čokoláda 75 %','sladke','bar','g',100,'horka_cokolada',0],['susienky','Sušienky','sladke','box','bal',1,null,0],['chipsy','Chipsy, slané snacky','sladke','bag','bal',1,null,0],
  ['napoj_pro','Proteínový nápoj (NÁPOJ)','doplnky','drink','bal',1,'napoj',0],['lecitin','Lecitín granulovaný','doplnky','jar','ks',1,'lecitin',0],
  ['wc_papier','Toaletný papier','drogeria','tp','bal',1,null,1],['vreckovky','Papierové vreckovky','drogeria','tp','bal',1,null,0],['zubna_pasta','Zubná pasta','drogeria','tube','ks',1,null,1],
  ['zubna_kefka','Zubné kefky','drogeria','tube','ks',1,null,0],['sampon','Šampón','drogeria','bottle','ks',1,null,1],['sprchovy','Sprchový gél','drogeria','bottle','ks',1,null,1],
  ['mydlo','Mydlo','drogeria','box','ks',1,null,1],['dezodorant','Dezodorant','drogeria','spray','ks',1,null,0],['holenie','Holenie, žiletky','drogeria','box','bal',1,null,0],
  ['prasok','Prací prášok / gél','domacnost','bottle','ks',1,null,1],['avivaz','Aviváž','domacnost','bottle','ks',1,null,0],['riad','Prostriedok na riad','domacnost','bottle','ks',1,null,1],
  ['umyvacka','Tablety do umývačky','domacnost','box','bal',1,null,0],['sponge','Špongie, handry','domacnost','sponge','bal',1,null,0],['odpad','Vrecia na odpad','domacnost','bag','bal',1,null,1],
  ['cistic','Čistiaci sprej','domacnost','spray','ks',1,null,0],['alobal','Alobal, fólia, papier na pečenie','domacnost','box','ks',1,null,0],['utierky','Papierové utierky','domacnost','tp','bal',1,null,0]
];
var STAPLE_UNITS = ['ks', 'g', 'kg', 'l', 'bal'];
