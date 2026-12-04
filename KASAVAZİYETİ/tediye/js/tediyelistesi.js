var sayilmamisKapRows = [];
var sayilmamisKapListVisible = false;

function toggleSayilmamisKapList() {
  sayilmamisKapListVisible = !sayilmamisKapListVisible;
  if (sayilmamisKapListVisible) {
    $("#gringo").empty();
    sayilmamisKapRows.forEach(function (row) {
      listelex(row);
    });
    $(".sayilmamis-kap-table").show();
    $("#sayilmamisKapListButton").text("Listeyi Gizle");
  } else {
    $(".sayilmamis-kap-table").hide();
    $("#sayilmamisKapListButton").text("Listeyi Göster");
  }
}

function normalizeTediyeKapTuru(value) {
  const normalized = String(value ?? "")
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9]/g, "");
  if (normalized === "FE" || normalized.startsWith("FERS") || normalized.includes("FERSUDE")) return "FERSUDE";
  if (normalized === "ST" || normalized === "ST20" || normalized.includes("ST20")) return "ST20";
  if (normalized === "ST10" || normalized === "S1" || normalized === "ST1" || normalized.includes("ST10") || normalized.includes("STA10")) return "ST10";
  if (normalized === "ST5" || normalized === "SA" || normalized === "STA" || normalized.includes("ST5") || normalized.includes("STA5")) return "ST5";
  return normalized;
}

function updateSayilmamisHeaderTotals(data) {
  const rows = Array.isArray(data) ? data : [];
  let packageTotal = 0;
  let capTotal = 0;

  rows.forEach(function (row) {
    if (!row) return;
    let type;
    let packages;
    if (Array.isArray(row)) {
      type = normalizeTediyeKapTuru(row[7]);
      packages = Number(String(row[9] ?? "").replace(",", ".")) || 0;
    } else {
      type = normalizeTediyeKapTuru(row.kapTuru);
      packages = Number(String(row.paketSayisi ?? "").replace(",", ".")) || 0;
    }
    packageTotal += packages;
    if (["FERSUDE", "ST20", "ST10", "ST5"].includes(type)) capTotal += 1;
  });

  const format = function (value) {
    return Number(value || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  };
  $("#sayilmamis-header-package-total").text(format(packageTotal));
  $("#sayilmamis-header-cap-total").text(format(capTotal));
}

function formatSayilmamisNumbers(container) {
  $(container).find("tr td").not(":first-child").each(function () {
    if (container === "#gringofersude" && String($(this).text()).trim() === "0") {
      $(this).text("");
      return;
    }
    const raw = $(this).text();
    if (!raw) return;
    const number = Number(String(raw).replace(/\./g, "").replace(",", "."));
    if (Number.isFinite(number)) {
      $(this).text(number.toLocaleString("tr-TR", { maximumFractionDigits: 2 }));
    }
  });
}

function renderFersudeTable(data) {
  const tbody = $("#gringofersude");
  if (!tbody.length) return;
  tbody.empty();

  const rows = Array.isArray(data)
    ? data
    : (Array.isArray(data?.rows) ? data.rows : []);
  const groups = new Map();
  rows.forEach(function (row) {
    if (!row) return;
    const arrayRow = Array.isArray(row);
    const type = normalizeTediyeKapTuru(arrayRow ? row[7] : (
      row.kapTuru ||
      row.tahKapTuru ||
      row.kapTuruAdi ||
      row.kapTuruKodu ||
      ""
    ));
    if (type !== "FERSUDE") return;

    const delivery = String(arrayRow ? (row[1] || "") : (
      row.subeDepoVmDurumAdi ||
      row.bulunduguSubeDepoVmDurumAdi ||
      row.teslimatYeri ||
      ""
    )).trim();
    const bank = String(arrayRow ? (row[5] || "") : (
      row.katilimciAdi ||
      row.ankKatilimci ||
      row.banka ||
      row.bankName ||
      ""
    )).trim();
    const denominationText = String(arrayRow ? (row[8] || "") : (
      row.kupurKodu ||
      row.kupur ||
      ""
    )).trim();
    const denominationMatch = denominationText.match(/(200|100|50|20|10|5)/);
    const denomination = denominationMatch ? denominationMatch[1] : "";
    const packages = Number(arrayRow ? row[9] : (row.paketSayisi ?? row.paketSayis ?? row.packageCount)) || 0;
    const resolvedDelivery = delivery || "Belirtilmemiş Teslimat Yeri";
    const resolvedBank = bank || "Belirtilmemiş Katılımcı";
    if (!resolvedDelivery || !resolvedBank) return;

    const key = resolvedDelivery + "\u0000" + resolvedBank;
    if (!groups.has(key)) {
      groups.set(key, {
        delivery: resolvedDelivery,
        bank: resolvedBank,
        denominations: { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0 },
        caps: { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0 },
        totalCaps: 0,
        totalPackages: 0
      });
    }
    const group = groups.get(key);
    if (Object.prototype.hasOwnProperty.call(group.denominations, denomination)) {
      group.denominations[denomination] += packages;
      group.caps[denomination] += 1;
    }
    group.totalCaps += 1;
    group.totalPackages += packages;
  });

  if (!groups.size) {
    tbody.append('<tr><td colspan="9" style="text-align:center;padding:12px;">FERSUDE kaydı bulunamadı</td></tr>');
    return;
  }

  const grand = { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0, totalPackages: 0 };
  const grandCaps = { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0, totalCaps: 0 };
  const deliveries = [...new Set([...groups.values()].map(function (group) { return group.delivery; }))];
  deliveries.forEach(function (delivery) {
    const deliveryGroups = [...groups.values()].filter(function (group) { return group.delivery === delivery; });
    const deliveryTotal = { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0, totalPackages: 0 };
    const deliveryCaps = { "200": 0, "100": 0, "50": 0, "20": 0, "10": 0, "5": 0, totalCaps: 0 };

    deliveryGroups.forEach(function (group) {
      ["200", "100", "50", "20", "10", "5"].forEach(function (denomination) {
        deliveryTotal[denomination] += group.denominations[denomination];
        deliveryCaps[denomination] += group.caps[denomination];
        grand[denomination] += group.denominations[denomination];
        grandCaps[denomination] += group.caps[denomination];
      });
      deliveryTotal.totalPackages += group.totalPackages;
      deliveryCaps.totalCaps += group.totalCaps;
      grand.totalPackages += group.totalPackages;
      grandCaps.totalCaps += group.totalCaps;
    });

    const deliveryCells = ["200", "100", "50", "20", "10", "5"].map(function (denomination) {
      return '<td val="' + deliveryTotal[denomination] + '" data="' + deliveryCaps[denomination] + '">' + (deliveryTotal[denomination] > 0 ? deliveryTotal[denomination] : "") + '</td>';
    }).join("");
    tbody.append('<tr class="fersude-delivery-subtotal" style="text-align:center;font-weight:700;height:30px;background:#eef1f3;">' +
      '<td colspan="2" style="text-align:left;padding-left:10px;background:#eef1f3;">' + delivery + '</td>' +
      deliveryCells +
      '<td val="' + deliveryTotal.totalPackages + '" data="' + deliveryCaps.totalCaps + '">' + (deliveryTotal.totalPackages > 0 ? deliveryTotal.totalPackages : "") + '</td></tr>');

    deliveryGroups.forEach(function (group) {
      const cells = ["200", "100", "50", "20", "10", "5"].map(function (denomination) {
        const value = group.denominations[denomination];
        const capValue = group.caps[denomination];
        return '<td val="' + value + '" data="' + (capValue > 0 ? capValue : 0) + '">' + (value > 0 ? value : "") + '</td>';
      }).join("");
      tbody.append('<tr style="text-align:center;"><td></td><td style="text-align:left;padding-left:50px">' + group.bank + '</td>' + cells +
        '<td val="' + group.totalPackages + '" data="' + group.totalCaps + '" style="font-weight:bold">' + (group.totalPackages > 0 ? group.totalPackages : "") + '</td></tr>');
    });
  });

  const grandCells = ["200", "100", "50", "20", "10", "5"].map(function (denomination) {
    return '<td val="' + grand[denomination] + '" data="' + grandCaps[denomination] + '">' + (grand[denomination] > 0 ? grand[denomination] : "") + '</td>';
  }).join("");
  tbody.append('<tr class="text-white" style="text-align:center;font-weight:bold;height:30px;background-color:#203849 !important;"><td colspan="2" style="text-align:left;padding-left:10px;">GENEL TOPLAM</td>' +
    grandCells + '<td val="' + grand.totalPackages + '" data="' + grandCaps.totalCaps + '">' + (grand.totalPackages > 0 ? grand.totalPackages : "") + '</td></tr>');

  formatSayilmamisNumbers("#gringofersude");
  $("#gringofersude tr td").filter(function () {
    return String($(this).text()).trim() === "0";
  }).text("");
}

function tediyelistesiall(data){
renderFersudeTable(data);
updateSayilmamisHeaderTotals(data);
window.setTimeout(function () {
  updateSayilmamisHeaderTotals(data);
}, 120);
const sourceRows = Array.isArray(data) ? data : [];
const sayilmamisDenominations = ["200", "100", "50", "20", "10", "5"];
data = sourceRows.map(function (row) {
  if (Array.isArray(row)) return row;
  const kupur = String(row.kupurKodu || "").match(/(200|100|50|20|10|5)/)?.[1] || "";
  const packages = Number(row.paketSayisi) || 0;
  const participant = String(row.katilimciAdi || "").trim();
  const delivery = String(row.subeDepoVmDurumAdi || row.bulunduguSubeDepoVmDurumAdi || "").trim();
  const legacyRow = [];
  legacyRow[0] = participant;
  legacyRow[1] = delivery;
  legacyRow[4] = packages;
  legacyRow[5] = participant;
  legacyRow[7] = row.kapTuru || "";
  legacyRow[8] = kupur;
  legacyRow[9] = packages;
  legacyRow[11] = 0;
  legacyRow[12] = packages;
  legacyRow[14] = packages;
  legacyRow[16] = packages;
  const type = normalizeTediyeKapTuru(row.kapTuru);
  const denominationIndex = { "200": 0, "100": 1, "50": 2, "20": 3, "10": 4, "5": 5 }[kupur];
  if (denominationIndex !== undefined) {
    if (type === "ST20") {
      legacyRow[16 + denominationIndex * 8] = packages;
    } else if (type === "ST10") {
      legacyRow[14 + denominationIndex * 8] = packages;
      legacyRow[6] = packages;
    } else if (type === "ST5") {
      legacyRow[12 + denominationIndex * 8] = packages;
      legacyRow[4] = packages;
    }
  }
  return legacyRow;
});
const uniqueArray = [];
 var bankname=[];
 var teslimat=[];
const uniqueArrayteslimat = [];
sayilmamisKapRows = [];
sayilmamisKapListVisible = false;
$("#gringo").empty();
$(".sayilmamis-kap-table").hide();
$("#sayilmamisKapListButton").text("Listeyi Göster");

 console.log(data);
 data.forEach((tahsilatDetay) => {
   teslimat.push(tahsilatDetay[1]);
   bankname.push(tahsilatDetay[5]);
   sayilmamisKapRows.push(tahsilatDetay);
 });
//  console.log(teslimat);

const array = bankname
array.forEach(item => {
if (!uniqueArray.includes(item)) {
uniqueArray.push(item)
}
});

const array1 = teslimat;
array1.forEach(item1 => {
if (!uniqueArrayteslimat.includes(item1)) {
uniqueArrayteslimat.push(item1)
}
});

console.log(uniqueArrayteslimat); //BURADA TESLİMAT YERİNİ TESPİT ETTİK

alldatalist=[];
var a=0;
var banknamelist="";
console.log(uniqueArray) 


$('#gringost20').empty();
$('#gringost10').empty();
$('#gringosa').empty();
$('#gringofersude').empty();


/////////////////////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////////////////////
                  var geneltoplamfet1=0; // S-20
                  var geneltoplamfet2=0; // S-20
                  var geneltoplamfet3=0; // S-20
                  var geneltoplamfet4=0; // S-20
                  var geneltoplamfet5=0; // S-20
                  var geneltoplamfet6=0; // S-20
                  var geneltoplamfet7=0; // S-20

                  var S10geneltoplamfet1=0; /// S-10
                  var S10geneltoplamfet2=0; /// S-10
                  var S10geneltoplamfet3=0; /// S-10
                  var S10geneltoplamfet4=0; /// S-10
                  var S10geneltoplamfet5=0; /// S-10
                  var S10geneltoplamfet6=0; /// S-10
                  var S10geneltoplamfet7=0; /// S-10

                  var SAgeneltoplamfet1=0; // SA  PAKET
                  var SAgeneltoplamfet2=0; // SA  PAKET
                  var SAgeneltoplamfet3=0; // SA  PAKET
                  var SAgeneltoplamfet4=0; // SA  PAKET
                  var SAgeneltoplamfet5=0; // SA  PAKET
                  var SAgeneltoplamfet6=0; // SA  PAKET
                  var SAgeneltoplamfet7=0; // SA  PAKET


                  var KAPSAgeneltoplamfet1=0; // SA // KAP
                  var KAPSAgeneltoplamfet2=0; // SA // KAP
                  var KAPSAgeneltoplamfet3=0; // SA // KAP
                  var KAPSAgeneltoplamfet4=0; // SA // KAP
                  var KAPSAgeneltoplamfet5=0; // SA // KAP
                  var KAPSAgeneltoplamfet6=0; // SA // KAP
                  var KAPSAgeneltoplamfet7=0; // SA // KAP

                  var FERSUDEgeneltoplamfet1=0;
                  var FERSUDEgeneltoplamfet2=0;
                  var FERSUDEgeneltoplamfet3=0;
                  var FERSUDEgeneltoplamfet4=0;
                  var FERSUDEgeneltoplamfet5=0;
                  var FERSUDEgeneltoplamfet6=0;
                  var FERSUDEgeneltoplamfet7=0;
                  var capST20GrandTotals = [0, 0, 0, 0, 0, 0];
                  var capST10GrandTotals = [0, 0, 0, 0, 0, 0];

uniqueArrayteslimat.forEach((teslimatyeritek)=> {


var alldatalist=[];
              uniqueArray.forEach((list) => {  // 1.teslimat yeri 1.banka 
              banknamelist=list;
              tutar=0;
              paket=0;
              tutarSA=0;
              paketSA=0;
              tutarFERSUDE=0;
              paketFERSUDE=0;
              tutarS1=0;
              paketS1=0;
              tutarST=0;
              paketST=0;

                tutar200=0;
                paket200=0;
              tutarSA200=0;
              paketSA200=0;
              tutarS1200=0;
              paketS1200=0;
              tutarST200=0;
              paketST200=0;

                tutar100=0;
                paket100=0;
              tutarSA100=0;
              paketSA100=0;
              tutarS1100=0;
              paketS1100=0;
              tutarST100=0;
              paketST100=0;


                tutar50=0;
                paket50=0;
              tutarSA50=0;
              paketSA50=0;
              tutarS150=0;
              paketS150=0;
              tutarST50=0;
              paketST50=0;


                tutar20=0;
                paket20=0;
              tutarSA20=0;
              paketSA20=0;
              tutarS120=0;
              paketS120=0;
              tutarST20=0;
              paketST20=0;



                tutar10=0;
                paket10=0;
              tutarSA10=0;
              paketSA10=0;
              tutarS110=0;
              paketS110=0;
              tutarST10=0;
              paketST10=0;


                tutar5=0;
                paket5=0;
              tutarSA5=0;
              paketSA5=0;
              tutarS15=0;
              paketS15=0;
              tutarST5=0;
              paketST5=0;


                kupur1sa=0;
                kupur2sa=0;
                kupur3sa=0;
                kupur4sa=0;
                kupur5sa=0;
                kupur6sa=0;
                kupur1fersude=0;
                kupur2fersude=0;
                kupur3fersude=0;
                kupur4fersude=0;
                kupur5fersude=0;
                kupur6fersude=0;
                var capST20 = [0, 0, 0, 0, 0, 0];
                var capST10 = [0, 0, 0, 0, 0, 0];
                paketFERSUDE200=0;
                paketFERSUDE100=0;
                paketFERSUDE50=0;
                paketFERSUDE20=0;
                paketFERSUDE10=0;
                paketFERSUDE5=0;



              var str=list; //////////// UNİC OLAN BANKA DÖNGÜDE 
              banknamelist=str;

              data.forEach((tahsilatDetay) => {

              var esit1=tahsilatDetay[5]; // banka ismi tüm datada
              var esit_teslimatyeri=tahsilatDetay[1]; // teslimat yeri 

             
              if(esit1==list & esit_teslimatyeri==teslimatyeritek){
              // toplam tutar ve paket
              var recordType = normalizeTediyeKapTuru(tahsilatDetay[7]);
              var denominationIndex = sayilmamisDenominations.indexOf(String(tahsilatDetay[8] || "").trim());
              if (denominationIndex >= 0) {
                if (recordType === "ST20") capST20[denominationIndex] += 1;
                if (recordType === "ST10") capST10[denominationIndex] += 1;
              }
              tutar+=tahsilatDetay[11];
              paket+=tahsilatDetay[9];

                        // SA toplam tutar ve paket
                        if(recordType === "ST5"){
                          tutarSA+=tahsilatDetay[11];
                          paketSA+=tahsilatDetay[9];

                                if(tahsilatDetay[8]=="200"){
                                tutarSA200+=tahsilatDetay[11];
                                paketSA200+=tahsilatDetay[9];
                                kupur1sa+=1;

                                }

                                if(tahsilatDetay[8]=="100"){
                                tutarSA100+=tahsilatDetay[11];
                                paketSA100+=tahsilatDetay[9];
                                kupur2sa+=1;
                                }

                                if(tahsilatDetay[8]=="50"){
                                tutarSA50+=tahsilatDetay[11];
                                paketSA50+=tahsilatDetay[9];
                                kupur3sa+=1;
                                }

                                if(tahsilatDetay[8]=="20"){
                                tutarSA20+=tahsilatDetay[11];
                                paketSA20+=tahsilatDetay[9];
                                kupur4sa+=1;
                                }

                                if(tahsilatDetay[8]=="10"){
                                tutarSA10+=tahsilatDetay[11];
                                paketSA10+=tahsilatDetay[9];
                                kupur5sa+=1;
                                }

                                if(tahsilatDetay[8]=="5"){
                                tutarSA5+=tahsilatDetay[11];
                                paketSA5+=tahsilatDetay[9];
                                kupur6sa+=1;
                                }


                        }

                        if(recordType === "FERSUDE"){
                          tutarFERSUDE+=tahsilatDetay[11];
                          paketFERSUDE+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="200") paketFERSUDE200+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="100") paketFERSUDE100+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="50") paketFERSUDE50+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="20") paketFERSUDE20+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="10") paketFERSUDE10+=tahsilatDetay[9];
                          if(tahsilatDetay[8]=="5") paketFERSUDE5+=tahsilatDetay[9];
                        }

                          // S1 toplam tutar ve paket
                        if(recordType === "ST10"){
                        tutarS1+=tahsilatDetay[11];
                        paketS1+=tahsilatDetay[9];

                              if(tahsilatDetay[8]=="200"){
                                tutarS1200+=tahsilatDetay[11];
                                paketS1200+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="100"){
                                tutarS1100+=tahsilatDetay[11];
                                paketS1100+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="50"){
                                tutarS150+=tahsilatDetay[11];
                                paketS150+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="20"){
                                tutarS120+=tahsilatDetay[11];
                                paketS120+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="10"){
                                tutarS110+=tahsilatDetay[11];
                                paketS110+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="5"){
                                tutarS15+=tahsilatDetay[11];
                                paketS15+=tahsilatDetay[9];

                                }




                        }
                        // ST toplam tutar ve paket
                        if(recordType === "ST20"){
                        tutarST+=tahsilatDetay[11];
                        paketST+=tahsilatDetay[9];


                              if(tahsilatDetay[8]=="200"){
                                tutarST200+=tahsilatDetay[11];
                                paketST200+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="100"){
                                tutarST100+=tahsilatDetay[11];
                                paketST100+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="50"){
                                tutarST50+=tahsilatDetay[11];
                                paketST50+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="20"){
                                tutarST20+=tahsilatDetay[11];
                                paketST20+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="10"){
                                tutarST10+=tahsilatDetay[11];
                                paketST10+=tahsilatDetay[9];

                                }

                                if(tahsilatDetay[8]=="5"){
                                tutarST5+=tahsilatDetay[11];
                                paketST5+=tahsilatDetay[9];

                                }



                        }




              }else{


              }

              });


              var alldata=[
           banknamelist, //0

                  tutar, //1
                  paket, //2
                tutarSA, //3
                paketSA, //4
                tutarS1, //5
                paketS1, //6
                tutarST, //7
                paketST, //8

               tutar200, //9
               paket200, //10
             tutarSA200, //11
             paketSA200, //12
             tutarS1200, //13
             paketS1200, //14
             tutarST200, //15
             paketST200, //16

               tutar100, //17
               paket100, //18
             tutarSA100, //19
             paketSA100, //20
             tutarS1100, //21
             paketS1100, //22
             tutarST100, //23
             paketST100, //24

                tutar50, //25
                paket50, //26
              tutarSA50, //27
              paketSA50, //28
              tutarS150, //29
              paketS150, //30
              tutarST50, //31
              paketST50, //32

                tutar20, //33
                paket20, //34
              tutarSA20, //35
              paketSA20, //36
              tutarS120, //37
              paketS120, //38
              tutarST20, //39
              paketST20, //40

                tutar10, //41
                paket10, //42
              tutarSA10, //43
              paketSA10, //44
              tutarS110, //45
              paketS110, //46
              tutarST10, //47
              paketST10, //48

                 tutar5, //49
                 paket5, //50
               tutarSA5, //51
               paketSA5, //52
               tutarS15, //53
               paketS15, //54
               tutarST5, //55
               paketST5, //56

              kupur1sa, //57
              kupur2sa, //58
              kupur3sa, //59
              kupur4sa, //60
              kupur5sa, //61
              kupur6sa, //62
              paketFERSUDE200, //63
              paketFERSUDE100, //64
              paketFERSUDE50, //65
              paketFERSUDE20, //66
              paketFERSUDE10, //67
              paketFERSUDE5, //68
              paketFERSUDE, //69
              ...capST20, //70-75
              ...capST10 //76-81

              ]

              if(alldata[2] > 0 || capST20.some((value) => value > 0) ||
                capST10.some((value) => value > 0) ||
                [kupur1sa, kupur2sa, kupur3sa, kupur4sa, kupur5sa, kupur6sa].some((value) => value > 0)){

                      alldatalist[a]=alldata
                      a=a+1;
              };
           
             

            
              }) // 1.teslimat yeri tüm bankalar alldatalistte

                    var text2="";// ST-20
                    var S10text2="";// ST-10
                    var SAtext2="";// ST-A
                    var FERSUDEtext2="";
                    var capST20Totals = [0, 0, 0, 0, 0, 0];
                    var capST10Totals = [0, 0, 0, 0, 0, 0];


                  var fet1=0;// ST-20
                  var fet2=0;// ST-20
                  var fet3=0;// ST-20
                  var fet4=0;// ST-20
                  var fet5=0;// ST-20
                  var fet6=0;// ST-20
                  var fet7=0;// ST-20

                  var S10fet1=0;  // ST-10
                  var S10fet2=0;  // ST-10
                  var S10fet3=0;  // ST-10
                  var S10fet4=0;  // ST-10
                  var S10fet5=0;  // ST-10
                  var S10fet6=0;  // ST-10
                  var S10fet7=0;  // ST-10
             
                  var SAfet1=0;   // SA PAKET 
                  var SAfet2=0;   // SAPAKET 
                  var SAfet3=0;   // SAPAKET 
                  var SAfet4=0;   // SAPAKET 
                  var SAfet5=0;   // SAPAKET 
                  var SAfet6=0;   // SAPAKET 
                  var SAfet7=0;   // SAPAKET 

                  var KAPSA1=0;   //SA KAP  AYRI OLMAK ZORUNDA PAKETTEN KAP ELDE EDİLMİYOR
                  var KAPSA2=0;   //SA KAP
                  var KAPSA3=0;   //SA KAP
                  var KAPSA4=0;   //SA KAP
                  var KAPSA5=0;   //SA KAP
                  var KAPSA6=0;   //SA KAP
                  var KAPSA7=0;   //SA KAP  TOPLAM SA
                  var FERSUDE1=0;
                  var FERSUDE2=0;
                  var FERSUDE3=0;
                  var FERSUDE4=0;
                  var FERSUDE5=0;
                  var FERSUDE6=0;
                  var FERSUDE7=0;

                alldatalist.forEach((liste) => {  // ST20 TOPLANIP BASILACAK
                for (var capIndex = 0; capIndex < 6; capIndex++) {
                  capST20Totals[capIndex] += Number(liste[70 + capIndex]) || 0;
                  capST10Totals[capIndex] += Number(liste[76 + capIndex]) || 0;
                }
                var rowST20Caps = sayilmamisDenominations.map((_, index) => Number(liste[70 + index]) || 0);
                var rowST10Caps = sayilmamisDenominations.map((_, index) => Number(liste[76 + index]) || 0);
                // ST20,,,,,,,,,,,,,,,,,,,,, conrol


                  fet1=fet1+liste[16];
                  fet2=fet2+liste[24];
                  fet3=fet3+liste[32];
                  fet4=fet4+liste[40];
                  fet5=fet5+liste[48];
                  fet6=fet6+liste[56];
                  fet7=fet7+liste[8];



                  text2= text2 +
                  '<tr val="'+ (liste[8] || rowST20Caps.reduce((sum, value) => sum + value, 0))+'" style="text-align: center;">'+
                  '<td></td>'+
                  '<td style="text-align: left; padding-left:50px">'+ liste[0] +'</td>'+                
                  '<td val="'+ liste[16]+'" data="'+ rowST20Caps[0]+'">'+ liste[16]+'</td>'+
                  '<td val="'+ liste[24]+'" data="'+ rowST20Caps[1]+'">'+ liste[24]+'</td>'+
                  '<td val="'+ liste[32]+'" data="'+ rowST20Caps[2]+'">'+ liste[32]+'</td>'+
                  '<td val="'+ liste[40]+'" data="'+ rowST20Caps[3]+'">'+ liste[40]+'</td>'+
                  '<td val="'+ liste[48]+'" data="'+ rowST20Caps[4]+'">'+ liste[48]+'</td>'+
                  '<td val="'+ liste[56]+'" data="'+ rowST20Caps[5]+'">'+ liste[56]+'</td>'+
                  '<td val="'+ liste[8]+'" data="'+ rowST20Caps.reduce((sum, value) => sum + value, 0)+'" style="font-weight:bold">'+ liste[8]+'</td>'+
                  '</tr>';  


                    // ST10,,,,,,,,,,,,,,,,,,,,, conrol
                  S10fet1=S10fet1+liste[14];
                  S10fet2=S10fet2+liste[22];
                  S10fet3=S10fet3+liste[30];
                  S10fet4=S10fet4+liste[38];
                  S10fet5=S10fet5+liste[46];
                  S10fet6=S10fet6+liste[54];
                  S10fet7=S10fet7+liste[6];

                  S10text2= S10text2 +
                  '<tr val="'+ (liste[6] || rowST10Caps.reduce((sum, value) => sum + value, 0))+'"  style="text-align: center;">'+
                  '<td></td>'+
                  '<td style="text-align: left; padding-left:50px">'+ liste[0] +'</td>'+                
                  '<td val="'+ liste[14]+'" data="'+ rowST10Caps[0]+'">'+ liste[14]+'</td>'+
                  '<td val="'+ liste[22]+'" data="'+ rowST10Caps[1]+'">'+ liste[22]+'</td>'+
                  '<td val="'+ liste[30]+'" data="'+ rowST10Caps[2]+'">'+ liste[30]+'</td>'+
                  '<td val="'+ liste[38]+'" data="'+ rowST10Caps[3]+'">'+ liste[38]+'</td>'+
                  '<td val="'+ liste[46]+'" data="'+ rowST10Caps[4]+'">'+ liste[46]+'</td>'+
                  '<td val="'+ liste[54]+'" data="'+ rowST10Caps[5]+'">'+ liste[54]+'</td>'+
                  '<td val="'+ liste[6]+'" data="'+ rowST10Caps.reduce((sum, value) => sum + value, 0)+'" style="font-weight:bold">'+ liste[6]+'</td>'+
                  '</tr>';  
                  // SA,,,,,,,,,,,,,,,,,,,,, conrol           
                  SAfet1=SAfet1+liste[12];
                  SAfet2=SAfet2+liste[20];
                  SAfet3=SAfet3+liste[28];
                  SAfet4=SAfet4+liste[36];
                  SAfet5=SAfet5+liste[44];
                  SAfet6=SAfet6+liste[52];
                  SAfet7=SAfet7+liste[4];

                             
                 var toplamsabanka =liste[57]+liste[58]+liste[59]+liste[60]+liste[61]+liste[62];

                  KAPSA1=KAPSA1+liste[57];
                  KAPSA2=KAPSA2+liste[58];
                  KAPSA3=KAPSA3+liste[59];
                  KAPSA4=KAPSA4+liste[60];
                  KAPSA5=KAPSA5+liste[61];
                  KAPSA6=KAPSA6+liste[62];
                  KAPSA7=KAPSA7+toplamsabanka;

                  SAtext2= SAtext2 +
                  '<tr val="'+ (liste[4] || toplamsabanka)+'"  style="text-align: center;">'+
                  '<td></td>'+
                  '<td style="text-align: left; padding-left:50px">'+ liste[0] +'</td>'+                
                  '<td val="'+ liste[12]+'" data="'+ liste[57]+'">'+ liste[12]+'</td>'+
                  '<td val="'+ liste[20]+'" data="'+ liste[58]+'">'+ liste[20]+'</td>'+
                  '<td val="'+ liste[28]+'" data="'+ liste[59]+'">'+ liste[28]+'</td>'+
                  '<td val="'+ liste[36]+'" data="'+ liste[60]+'">'+ liste[36]+'</td>'+
                  '<td val="'+ liste[44]+'" data="'+ liste[61]+'">'+ liste[44]+'</td>'+
                  '<td val="'+ liste[52]+'" data="'+ liste[62]+'">'+ liste[52]+'</td>'+
                  '<td val="'+ liste[4]+'" data="'+  toplamsabanka+'" style="font-weight:bold">'+ liste[4]+'</td>'+
                  '</tr>';
                  FERSUDE1 += liste[63] || 0;
                  FERSUDE2 += liste[64] || 0;
                  FERSUDE3 += liste[65] || 0;
                  FERSUDE4 += liste[66] || 0;
                  FERSUDE5 += liste[67] || 0;
                  FERSUDE6 += liste[68] || 0;
                  FERSUDE7 += liste[69] || 0;

                  FERSUDEtext2 +=
                  '<tr val="'+ (liste[69] || 0) +'" style="text-align: center;">'+
                  '<td></td>'+
                  '<td style="text-align: left; padding-left:50px">'+ liste[0] +'</td>'+
                  '<td val="'+ (liste[63] || 0) +'" data="'+ ((liste[63] || 0) > 0 ? 1 : 0) +'">'+ (liste[63] || 0) +'</td>'+
                  '<td val="'+ (liste[64] || 0) +'" data="'+ ((liste[64] || 0) > 0 ? 1 : 0) +'">'+ (liste[64] || 0) +'</td>'+
                  '<td val="'+ (liste[65] || 0) +'" data="'+ ((liste[65] || 0) > 0 ? 1 : 0) +'">'+ (liste[65] || 0) +'</td>'+
                  '<td val="'+ (liste[66] || 0) +'" data="'+ ((liste[66] || 0) > 0 ? 1 : 0) +'">'+ (liste[66] || 0) +'</td>'+
                  '<td val="'+ (liste[67] || 0) +'" data="'+ ((liste[67] || 0) > 0 ? 1 : 0) +'">'+ (liste[67] || 0) +'</td>'+
                  '<td val="'+ (liste[68] || 0) +'" data="'+ ((liste[68] || 0) > 0 ? 1 : 0) +'">'+ (liste[68] || 0) +'</td>'+
                  '<td val="'+ (liste[69] || 0) +'" data="'+ ((liste[69] || 0) > 0 ? 1 : 0) +'">'+ (liste[69] || 0) +'</td>'+
                  '</tr>';

                  

                  

                  });
 // ST20,,,,,,,,,,,,,,,,,,,,, conrol
                                var text =
                                '<tr class="alert-dark" style="text-align: center; font-weight: bold;">'+
                                '<td colspan="2" style="text-align: left; padding-left: 10px;">'+teslimatyeritek+'</td>'+
                                '<td val="'+ fet1+'" data="'+ capST20Totals[0]+'">'+ fet1 +'</td>'+
                                '<td val="'+ fet2+'" data="'+ capST20Totals[1]+'">'+ fet2 +'</td>'+
                                '<td val="'+ fet3+'" data="'+ capST20Totals[2]+'">'+ fet3 +'</td>'+
                                '<td val="'+ fet4+'" data="'+ capST20Totals[3]+'">'+ fet4 +'</td>'+
                                '<td val="'+ fet5+'" data="'+ capST20Totals[4]+'">'+ fet5 +'</td>'+
                                '<td val="'+ fet6+'" data="'+ capST20Totals[5]+'">'+ fet6 +'</td>'+
                                '<td val="'+ fet7+'" data="'+ capST20Totals.reduce((sum, value) => sum + value, 0)+'">'+ fet7 +'</td>'+
                                '</tr>';


                                if(fet7 > 0 || capST20Totals.some((value) => value > 0)){
                                $('#gringost20').append(text);
                                $('#gringost20').append(text2);
                                };


                                geneltoplamfet1=geneltoplamfet1+fet1;
                                geneltoplamfet2=geneltoplamfet2+fet2;
                                geneltoplamfet3=geneltoplamfet3+fet3;
                                geneltoplamfet4=geneltoplamfet4+fet4;
                                geneltoplamfet5=geneltoplamfet5+fet5;
                                geneltoplamfet6=geneltoplamfet6+fet6;
                                geneltoplamfet7=geneltoplamfet7+fet7;
                                for (var capIndex = 0; capIndex < 6; capIndex++) {
                                  capST20GrandTotals[capIndex] += capST20Totals[capIndex];
                                }

 // ST10,,,,,,,,,,,,,,,,,,,,, conrol
                                 var S10text =
                                '<tr class="alert-dark" style="text-align: center; font-weight: bold;">'+
                                '<td colspan="2" style="text-align: left; padding-left: 10px;">'+teslimatyeritek+'</td>'+
                                '<td val="'+ S10fet1+'" data="'+ capST10Totals[0]+'">'+ S10fet1 +'</td>'+
                                '<td val="'+ S10fet2+'" data="'+ capST10Totals[1]+'">'+ S10fet2 +'</td>'+
                                '<td val="'+ S10fet3+'" data="'+ capST10Totals[2]+'">'+ S10fet3 +'</td>'+
                                '<td val="'+ S10fet4+'" data="'+ capST10Totals[3]+'">'+ S10fet4 +'</td>'+
                                '<td val="'+ S10fet5+'" data="'+ capST10Totals[4]+'">'+ S10fet5 +'</td>'+
                                '<td val="'+ S10fet6+'" data="'+ capST10Totals[5]+'">'+ S10fet6 +'</td>'+
                                '<td val="'+ S10fet7+'" data="'+ capST10Totals.reduce((sum, value) => sum + value, 0)+'">'+ S10fet7 +'</td>'+
                                '</tr>';


                                if(S10fet7 > 0 || capST10Totals.some((value) => value > 0)){
                                $('#gringost10').append(S10text);
                                $('#gringost10').append(S10text2);
                                };


                                S10geneltoplamfet1=S10geneltoplamfet1+S10fet1;
                                S10geneltoplamfet2=S10geneltoplamfet2+S10fet2;
                                S10geneltoplamfet3=S10geneltoplamfet3+S10fet3;
                                S10geneltoplamfet4=S10geneltoplamfet4+S10fet4;
                                S10geneltoplamfet5=S10geneltoplamfet5+S10fet5;
                                S10geneltoplamfet6=S10geneltoplamfet6+S10fet6;
                                S10geneltoplamfet7=S10geneltoplamfet7+S10fet7;
                                for (var capIndex = 0; capIndex < 6; capIndex++) {
                                  capST10GrandTotals[capIndex] += capST10Totals[capIndex];
                                }
// STA,,,,,,,,,,,,,,,,,,,,, conrol
                                 var SAtext =
                                '<tr class="alert-dark" style="text-align: center; font-weight: bold;">'+
                                '<td colspan="2" style="text-align: left; padding-left: 10px;">'+teslimatyeritek+'</td>'+
                                '<td val="'+ SAfet1+'" data="'+ KAPSA1+'">'+ SAfet1 +'</td>'+
                                '<td val="'+ SAfet2+'" data="'+ KAPSA2+'">'+ SAfet2 +'</td>'+
                                '<td val="'+ SAfet3+'" data="'+ KAPSA3+'">'+ SAfet3 +'</td>'+
                                '<td val="'+ SAfet4+'" data="'+ KAPSA4+'">'+ SAfet4 +'</td>'+
                                '<td val="'+ SAfet5+'" data="'+ KAPSA5+'">'+ SAfet5 +'</td>'+
                                '<td val="'+ SAfet6+'" data="'+ KAPSA6+'">'+ SAfet6 +'</td>'+
                                '<td val="'+ SAfet7+'" data="'+ KAPSA7+'">'+ SAfet7 +'</td>'+
                                '</tr>';


                                if(SAfet7 > 0 || KAPSA7 > 0){
                                $('#gringosa').append(SAtext);
                                $('#gringosa').append(SAtext2);
                                };


                                SAgeneltoplamfet1=SAgeneltoplamfet1+SAfet1;
                                SAgeneltoplamfet2=SAgeneltoplamfet2+SAfet2;
                                SAgeneltoplamfet3=SAgeneltoplamfet3+SAfet3;
                                SAgeneltoplamfet4=SAgeneltoplamfet4+SAfet4;
                                SAgeneltoplamfet5=SAgeneltoplamfet5+SAfet5;
                                SAgeneltoplamfet6=SAgeneltoplamfet6+SAfet6;
                                SAgeneltoplamfet7=SAgeneltoplamfet7+SAfet7;

                                KAPSAgeneltoplamfet1=KAPSAgeneltoplamfet1+KAPSA1;
                                KAPSAgeneltoplamfet2=KAPSAgeneltoplamfet2+KAPSA2;
                                KAPSAgeneltoplamfet3=KAPSAgeneltoplamfet3+KAPSA3;
                                KAPSAgeneltoplamfet4=KAPSAgeneltoplamfet4+KAPSA4;
                                KAPSAgeneltoplamfet5=KAPSAgeneltoplamfet5+KAPSA5;
                                KAPSAgeneltoplamfet6=KAPSAgeneltoplamfet6+KAPSA6;
                                KAPSAgeneltoplamfet7=KAPSAgeneltoplamfet7+KAPSA7;
                                FERSUDEgeneltoplamfet1 += FERSUDE1;
                                FERSUDEgeneltoplamfet2 += FERSUDE2;
                                FERSUDEgeneltoplamfet3 += FERSUDE3;
                                FERSUDEgeneltoplamfet4 += FERSUDE4;
                                FERSUDEgeneltoplamfet5 += FERSUDE5;
                                FERSUDEgeneltoplamfet6 += FERSUDE6;
                                FERSUDEgeneltoplamfet7 += FERSUDE7;

/////////////////////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////////////////////
/////////////////////////////////////////////////////////////////////////////////////////////




});
        // S20,,,,,,,,,,alttoplamlar,,,,,,,,,,, conrol        
    var geneltoplamtext =
                '<tr class="text-white" style="text-align: center; font-weight: bold; height:30px; background-color:#203849 !important;">'+
                '<td colspan="2" style="text-align: left; padding-left: 10px;">GENEL TOPLAM</td>'+
                '<td val="'+ geneltoplamfet1+'" data="'+ capST20GrandTotals[0]+'">'+ geneltoplamfet1+'</td>'+
                '<td val="'+ geneltoplamfet2+'" data="'+ capST20GrandTotals[1]+'">'+ geneltoplamfet2+'</td>'+
                '<td val="'+ geneltoplamfet3+'" data="'+ capST20GrandTotals[2]+'">'+ geneltoplamfet3+'</td>'+
                '<td val="'+ geneltoplamfet4+'" data="'+ capST20GrandTotals[3]+'">'+ geneltoplamfet4+'</td>'+
                '<td val="'+ geneltoplamfet5+'" data="'+ capST20GrandTotals[4]+'">'+ geneltoplamfet5+'</td>'+
                '<td val="'+ geneltoplamfet6+'" data="'+ capST20GrandTotals[5]+'">'+ geneltoplamfet6+'</td>'+
                '<td val="'+ geneltoplamfet7+'" data="'+ capST20GrandTotals.reduce((sum, value) => sum + value, 0)+'">'+ geneltoplamfet7+'</td>'+
                '</tr>';

$('#gringost20').append(geneltoplamtext);

$("#gringost20 tr").each(function() {  // değeri o olan bankalar cıkarılacak
if($(this).attr("val")=="0"){
$(this).attr("style", "display:none");
};
});

$("#gringost20 tr td").each(function() {
console.log($(this).text());
if($(this).text()=="0"){
$(this).text("");
};
});

        // S10,,,,,,,,,alttoplamlar,,,,,,,,,,,, conrol     
    var S10geneltoplamtext =
                '<tr class="text-white" style="text-align: center; font-weight: bold; height:30px; background-color:#203849 !important;">'+
                '<td colspan="2" style="text-align: left; padding-left: 10px;">GENEL TOPLAM</td>'+
                '<td  val="'+ S10geneltoplamfet1+'" data="'+ capST10GrandTotals[0]+'" >'+ S10geneltoplamfet1+'</td>'+
                '<td  val="'+ S10geneltoplamfet2+'" data="'+ capST10GrandTotals[1]+'" >'+ S10geneltoplamfet2+'</td>'+
                '<td  val="'+ S10geneltoplamfet3+'" data="'+ capST10GrandTotals[2]+'" >'+ S10geneltoplamfet3+'</td>'+
                '<td  val="'+ S10geneltoplamfet4+'" data="'+ capST10GrandTotals[3]+'" >'+ S10geneltoplamfet4+'</td>'+
                '<td  val="'+ S10geneltoplamfet5+'" data="'+ capST10GrandTotals[4]+'" >'+ S10geneltoplamfet5+'</td>'+
                '<td  val="'+ S10geneltoplamfet6+'" data="'+ capST10GrandTotals[5]+'" >'+ S10geneltoplamfet6+'</td>'+
                '<td  val="'+ S10geneltoplamfet7+'" data="'+ capST10GrandTotals.reduce((sum, value) => sum + value, 0)+'" >'+ S10geneltoplamfet7+'</td>'+
                '</tr>';

          $('#gringost10').append(S10geneltoplamtext);

          $("#gringost10 tr").each(function() {  // değeri o olan bankalar cıkarılacak
          if($(this).attr("val")=="0"){
          $(this).attr("style", "display:none");
          };
          });

          $("#gringost10 tr td").each(function() {
          console.log($(this).text());
          if($(this).text()=="0"){
          $(this).text("");
          };
          });
        // Sa,,,,,,,,alttoplamlar,,,,,,,,,,,,, conrol    
    var SAgeneltoplamtext =
                '<tr class="text-white" style="text-align: center; font-weight: bold; height:30px; background-color:#203849 !important;">'+
                '<td colspan="2" style="text-align: left; padding-left: 10px;">GENEL TOPLAM</td>'+
                '<td  val="'+ SAgeneltoplamfet1+'" data="'+ KAPSAgeneltoplamfet1+'" >'+ SAgeneltoplamfet1+'</td>'+
                '<td  val="'+ SAgeneltoplamfet2+'" data="'+ KAPSAgeneltoplamfet2+'" >'+ SAgeneltoplamfet2+'</td>'+
                '<td  val="'+ SAgeneltoplamfet3+'" data="'+ KAPSAgeneltoplamfet3+'" >'+ SAgeneltoplamfet3+'</td>'+
                '<td  val="'+ SAgeneltoplamfet4+'" data="'+ KAPSAgeneltoplamfet4+'" >'+ SAgeneltoplamfet4+'</td>'+
                '<td  val="'+ SAgeneltoplamfet5+'" data="'+ KAPSAgeneltoplamfet5+'" >'+ SAgeneltoplamfet5+'</td>'+
                '<td  val="'+ SAgeneltoplamfet6+'" data="'+ KAPSAgeneltoplamfet6+'" >'+ SAgeneltoplamfet6+'</td>'+
                '<td  val="'+ SAgeneltoplamfet7+'" data="'+ KAPSAgeneltoplamfet7+'" >'+ SAgeneltoplamfet7+'</td>'+
                '</tr>';

    $('#gringosa').append(SAgeneltoplamtext);

$("#gringosa tr").each(function() {  // değeri o olan bankalar cıkarılacak
if($(this).attr("val")=="0"){
$(this).attr("style", "display:none");
};
});


    $("#gringosa tr td").each(function() {
    console.log($(this).text());
        if($(this).text()=="0"){
                $(this).text("");
        };
    });
    formatSayilmamisNumbers("#gringost20");
    formatSayilmamisNumbers("#gringost10");
    formatSayilmamisNumbers("#gringosa");
    formatSayilmamisNumbers("#gringofersude");

};





$("#st20option1paket").on('change', function() { 
    $("#gringost20 tr td").each(function() { 
          if($(this).attr("val")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("val"))  
          }
    });
    formatSayilmamisNumbers("#gringost20");
});

$("#st20option2kap").on('change', function() {
      $("#gringost20 tr td").each(function() { 
          if($(this).attr("data")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("data"))  
          }
      });
      formatSayilmamisNumbers("#gringost20");
});

$("#st10option1paket").on('change', function() {
        $("#gringost10 tr td").each(function() { 
          if($(this).attr("val")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("val"))  
          }
        });
        formatSayilmamisNumbers("#gringost10");

});

$("#st10option2kap").on('change', function() {
      $("#gringost10 tr td").each(function() { 
          if($(this).attr("data")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("data"))  
          }
      });
      formatSayilmamisNumbers("#gringost10");
});


$("#saoption1paket").on('change', function() {
        $("#gringosa tr td").each(function() { 
          if($(this).attr("val")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("val"))  
          }
        });
        formatSayilmamisNumbers("#gringosa");
});

$("#saoption2kap").on('change', function() {
        $("#gringosa tr td").each(function() { 
          if($(this).attr("data")=="0"){
          $(this).text("")  
          }else{
          $(this).text( $(this).attr("data"))  
          }
        });
        formatSayilmamisNumbers("#gringosa");
});
$("#fersudeoption1paket").on('change', function() {
  $("#gringofersude tr td").each(function() {
    if($(this).attr("val")==="0"){ $(this).text(""); }
    else { $(this).text($(this).attr("val")); }
  });
  formatSayilmamisNumbers("#gringofersude");
});
$("#fersudeoption2kap").on('change', function() {
  $("#gringofersude tr td").each(function() {
    if($(this).attr("data")==="0"){ $(this).text(""); }
    else { $(this).text($(this).attr("data")); }
  });
  formatSayilmamisNumbers("#gringofersude");
});

function syncSayilmamisMode(mode) {
  const paketIds = ["#st20option1paket", "#st10option1paket", "#saoption1paket"];
  paketIds.push("#fersudeoption1paket");
  const kapIds = ["#st20option2kap", "#st10option2kap", "#saoption2kap"];
  kapIds.push("#fersudeoption2kap");
  window.sayilmamisSyncing = true;

  paketIds.forEach(function (id) {
    $(id).prop("checked", mode === "paket");
    $(id).closest("label").toggleClass("active", mode === "paket");
  });
  kapIds.forEach(function (id) {
    $(id).prop("checked", mode === "kap");
    $(id).closest("label").toggleClass("active", mode === "kap");
  });

  if (mode === "paket") {
    $("#st20option1paket").trigger("change");
    $("#st10option1paket").trigger("change");
    $("#saoption1paket").trigger("change");
    $("#fersudeoption1paket").trigger("change");
  } else {
    $("#st20option2kap").trigger("change");
    $("#st10option2kap").trigger("change");
    $("#saoption2kap").trigger("change");
    $("#fersudeoption2kap").trigger("change");
  }
  window.sayilmamisSyncing = false;
}

$("[data-sayilmamis-mode]").on("change.sayilmamisMode", function () {
  if (this.checked && !window.sayilmamisSyncing) {
    syncSayilmamisMode($(this).data("sayilmamis-mode"));
  }
});

$(function () {
  syncSayilmamisMode("paket");
});


function listelex(data){
  const teslimatTarihi = formatTediyeDate(data[3]);
  const tarih = formatTediyeDate(data[10]);
  const satilabilecekTarih = formatTediyeDate(data[12]);

   var liste=
    '<tr>'+
            
            '<td  class="text-center pr-2  liste">'+data[1]+'</td>'+
           
            '<td  class="text-center pr-2  liste">'+data[3]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[4]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[5]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[6]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[7]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[8]+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[9]+'</td>'+
            '<td  class="text-center pr-2  liste">'+tarih+'</td>'+
            '<td  class="text-center pr-2  liste">'+data[11]+'</td>'+
            '<td  class="text-center pr-2  liste">'+satilabilecekTarih+'</td>'+
          
          
    '</tr>';
   
   
   
   $('#gringo').append(liste);
   $('#date').text(teslimatTarihi);

}

function formatTediyeDate(value) {
    const text = String(value || '').trim();
    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
        return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
    }
    const trMatch = text.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
    if (trMatch) {
        return `${trMatch[1]}.${trMatch[2]}.${trMatch[3]}`;
    }
    const serial = Number(value);
    if (!Number.isFinite(serial) || serial <= 0) {
        return text;
    }
    const date = getJsDateFromExcel(serial);
    return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString('tr-TR')
        : text;
}

function ExcelDateToJSDate(serial) {
    var utc_days  = Math.floor(serial - 25569);
    var utc_value = utc_days * 86400;                                        
    var date_info = new Date(utc_value * 1000);
 
    var fractional_day = serial - Math.floor(serial) + 0.0000001;
 
    var total_seconds = Math.floor(86400 * fractional_day);
 
    var seconds = total_seconds % 60;
 
    total_seconds -= seconds;
 
    var hours = Math.floor(total_seconds / (60 * 60));
    var minutes = Math.floor(total_seconds / 60) % 60;
 
    return new Date(date_info.getFullYear(), date_info.getMonth(), date_info.getDate(), hours, minutes, seconds);
 }

 function getJsDateFromExcel(excelDate){
    const SECONDS_IN_DAY = 24 * 60 * 60;
    const MISSING_LEAP_YEAR_DAY = SECONDS_IN_DAY * 1000;
    const MAGIC_NUMBER_OF_DAYS = (25567 + 2);    
    if (!Number(excelDate)) {
        
    }

    const delta = excelDate - MAGIC_NUMBER_OF_DAYS;
    const parsed = delta * MISSING_LEAP_YEAR_DAY;
    const date = new Date(parsed)

    return date
}




