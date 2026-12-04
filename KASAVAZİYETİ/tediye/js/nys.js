function nysgetdata(){
var url1="https://uygulama.tcmb.gov.tr/MBNNYBI/sayilmamisKapListesi/getSayilmamisKapListesi.json?start=0&limit=50&depoKodu=400&vezneServisKodu=167&tarih=07%2F02%2F2025&subeKodu=1&katilimciId=&tahKapTuru=&kupurKodu=&page=1&sort=%5B%7B%22property%22%3A%22islemTarihi%22%2C%22direction%22%3A%22ASC%22%7D%2C%7B%22property%22%3A%22katilimciAdi%22%2C%22direction%22%3A%22ASC%22%7D%2C%7B%22property%22%3A%22kupurKodu%22%2C%22direction%22%3A%22DESC%22%7D%5D";


$.ajax({
            url: url1,
            type: 'GET',
            dataType: 'json',
            headers: {
                
            },
            contentType: 'application/json; charset=utf-8',
            success: function (result) {
               // CallBack(result);
            },
            error: function (error) {
                
            }
        });

}
 

















//    w=window.open();
//    w.document.write("TCMB ankara şubesi vezne servisi");
// w.document.write(document.getElementById('collapseExample6').innerHTML);
// w.print(print);
// w.close();



$(".yazdirtediye").on('click', function() {
 


   
   var check78=[0];// tediyeler datası
   var check88=[0]; //çıkışlar  datası
   var check98=[0]; //geneltoplamlar  datası

   var checksutun=[0,0,0,0];
   var checkkupur=[0,0,0,0,0,0];
   var sayılmamıstoplamkap =$("#geneltoplamkalanalt4").text();
   var sayılmamıstoplampaket =$("#geneltoplamkalanalt5").text();
   var sayılmamıstoplamtutar =$("#geneltoplamkalanalt6").text();
   var date =$("#date").text();
   

   $("#anababa .checkstr").each(function() {
       var serdar=$(this).text();  
       serdar=$.trim(serdar);
       serdar=serdar.replaceAll(".","")
             if(serdar=="" || serdar=="0" ){
             $(this).text("");
             check78.push(0);
             }else{
             var strvalue= serdar;
             var floatvalue = parseFloat(strvalue);
             check78.push(floatvalue);
             $(this).text(floatvalue.toLocaleString("tr"));
             }

   });

   $(".param").each(function() {
      var serdar=$(this).text();  
     
        check88.push(serdar);
          
   });


            
   $(".geneltoplam").each(function() {
      var serdar=$(this).text();  
     
        check98.push(serdar);

  });
   
          console.log(check78.length);
          console.log(check88.length);
          console.log(check98.length);       
        

         /////////kupür control//////////////////

            if(check98[12]!==0) // 200
            {
            checkkupur[0]=1;

            }
            if(check98[25]!==0) //100
            {
            checkkupur[1]=1;

            }
            if(check98[38]!==0) //50
            {
            checkkupur[2]=1;

            }
            if(check98[51]!==0)//20
            {
            checkkupur[3]=1;

            }
            if(check98[64]!==0)//10
            {
            checkkupur[4]=1;

            }
            if(check98[77]!==0)//5
            {
            checkkupur[5]=1;

            }
         ////////////////////////////////////////

         /////////ST-20 CONTROL//////////////////
         if(check98[79]!==0)
            {
               checksutun[0]=1;
   
            }
         ////////////////////////////////////////

         /////////ST-10 CONTROL//////////////////
         if(check98[82]!==0)
            {
               checksutun[1]=1;
   
            }
         ////////////////////////////////////////

         /////////SA CONTROL/////////////////////
         if(check98[85]!==0)
            {
               checksutun[2]=1;
   
            }
         ////////////////////////////////////////

         ////////TEMİZ CONTROL///////////////////
         if(check98[87]!==0)
            {
               checksutun[3]=1;
   
            }
         ////////////////////////////////////////
     
console.log(checkkupur);
console.log(checksutun);
var font_size=10;
bodydata=[];
contentdata= [
       
 
   {
        style: 'tableExample',
      //   widths: [ '*','*','*','*','*','*','*','*','*','*','*','*','*'],
        table: {
     
        headerRows: 1,
  
        body:bodydata
                },

   },

];


header1=
 
   [ 
     {text:'',style: 'tableHeader',    colSpan: 1, bold:true, alignment: 'center',fontSize: 12,border:[false,false,false,false]},
     {text:'200TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'100TL',style: 'tableHeader',    colSpan: 1, bold:true, alignment: 'center',fontSize: 12},
  
     {text:'50TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'20TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'10TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'5TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'TOPLAM',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
 
   
   ];
   header1a=
 
   [ 
     {text:'',style: 'tableHeader',    colSpan: 1, bold:true, alignment: 'center',fontSize: 12,border:[false,false,false,false]},
     {text:'200TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'100TL',style: 'tableHeader',    colSpan: 1, bold:true, alignment: 'center',fontSize: 12},
  
     {text:'50TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'20TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'10TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'5TL',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},
     {text:'TOPLAM',style: 'tableHeader',    colSpan: 2, bold:true, alignment: 'center',fontSize: 12},
     {},

   
   ];
   header2=
 
   [  
      {text: 'Temiz Çıkış', fontSize: 10,    bold:false, alignment: 'right',colSpan: 1},       
      {text: check88[4],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
      {},
      {text: check88[5],fontSize: font_size, bold:false, alignment: 'right',colSpan: 1}, 
    
      {text: check88[6],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
      {},
      {text: check88[7],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
      {},
      {text: check88[8],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
      {},
      {text: check88[9],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
      {},
      {text: check88[10],fontSize:font_size, bold:false,  alignment:'right',colSpan:2},
      {},
   
   
  ];

  header3=
 
  [ 
   {text: 'Sayılmamış Çıkış', fontSize: 10,bold:false, alignment: 'right',colSpan: 1},       
   {text: check88[11],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[12],fontSize: font_size, bold:false, alignment: 'right',colSpan: 1}, 
   {text: check88[13],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[14],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
   {},
   {text: check88[15],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[16],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
   {},
   {text: check88[17],fontSize:font_size,  bold:false,  alignment:'right',colSpan: 2},
   {},

  
 ];
 header4=
 
 [ 
  {text: 'Toplam Çıkış', fontSize: 10,    bold:false, alignment: 'right',colSpan: 1},       
  {text: check88[18],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
  {},
  {text: check88[19],fontSize: font_size, bold:false, alignment: 'right',colSpan: 1}, 

  {text: check88[20],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
  {},
  {text: check88[21],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
  {},
  {text: check88[22],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
  {},
  {text: check88[23],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
  {},
  {text: check88[24],fontSize:font_size,  bold:false,  alignment:'right',colSpan: 2},
  {},

 
];


 header5=
 
 [ 
   {text: "", fontSize: 10,  bold:true, alignment: 'right',colSpan: 1,border:[false,false,false,false]},       
   {text: "",fontSize: font_size, bold:true, alignment: 'right',colSpan: 2,border:[false,false,false,false]},
   {border:[false,false,false,false]},
   {text: "",fontSize: font_size, bold:true, alignment: 'right',colSpan: 1,border:[false,false,false,false]}, 
 
   {text:"",fontSize: font_size, bold:true, alignment: 'right',colSpan: 2,border:[false,false,false,false]},
   {border:[false,false,false,false]},
   {text: "",fontSize: font_size, bold:true, alignment: 'right',colSpan: 2,border:[false,false,false,false]}, 
   {border:[false,false,false,false]},
   {text: "",fontSize: font_size, bold:true, alignment: 'right',colSpan: 2,border:[false,false,false,false]},
   {border:[false,false,false,false]},
   {text: "",fontSize: font_size, bold:true, alignment: 'right',colSpan: 2,border:[false,false,false,false]}, 
   {border:[false,false,false,false]},
   {text: "",fontSize:font_size,  bold:true,  alignment:'right',colSpan: 2,border:[false,false,false,false]},
   {border:[false,false,false,false]},

 
];


   
    
header6=
 
[ 
   {text: 'Toplam Tediye', fontSize: 10,   bold:false, alignment: 'right',colSpan: 1},       
   {text: check88[25],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[26],fontSize: font_size, bold:false, alignment: 'right',colSpan: 1}, 

   {text: check88[27],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[28],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
   {},
   {text: check88[29],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2},
   {},
   {text: check88[30],fontSize: font_size, bold:false, alignment: 'right',colSpan: 2}, 
   {},
   {text: check88[31],fontSize:font_size,  bold:false,  alignment:'right',colSpan: 2},
   {},
 

];

header7=
 
[ 
      {text: 'Tahsilat Kasası', fontSize: 10, bold:true, alignment: 'right',colSpan: 1},       
      {text: check88[32],fontSize: 10, bold:true, alignment: 'right',colSpan: 2},
      {},
      {text: check88[33],fontSize: 10, bold:true, alignment: 'right',colSpan: 1}, 

      {text: check88[34],fontSize: 10, bold:true, alignment: 'right',colSpan: 2},
      {},
      {text: check88[35],fontSize: 10, bold:true, alignment: 'right',colSpan: 2}, 
      {},
      {text: check88[36],fontSize: 10, bold:true, alignment: 'right',colSpan: 2},
      {},
      {text: check88[37],fontSize: 10, bold:true, alignment: 'right',colSpan: 2}, 
      {},
      {text: check88[38],fontSize:10,  bold:true,  alignment:'right',colSpan: 2},
      {},
   

];

header8= 
[ 
 
      {text:"Toplam Tediye Ödemeleri:",fontSize: 16,border:[false,false,false,false],colSpan: 14,  bold:true},
      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},     
   

];
header9= 
[ 
 
      {text:"Şambrfort Çıkışları:",fontSize: 16,border:[false,false,false,false],colSpan: 14,  bold:true},
      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},    
   

];

datename= 
[ 
 
      {text:date,fontSize: 16,border:[false,false,false,false],colSpan: 14,  bold:true,alignment:'right'},
      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},    
   

];

bilginotu= 
[ 
 
      {text:"*TCMB Ankara Şubesi bankalar tediye gişesi tarafından vezne iç işlerinde kullanılmak üzere hazırlanan bilgi notudur. Banka adına herhangi bir belge niteliği taşımaz",fontSize: 10,border:[false,false,false,false],colSpan: 14,  bold:true},
      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},      {},     
   

];

header10= 
[ 
 
      {text:"",fontSize: 10,colSpan: 1,border:[false,false,false,false]},      
      {alignment: 'center', bold:true,text:"ST-20",fontSize: 12,colSpan: 3},
      {},
      {},
      {alignment: 'center',bold:true,text:"ST-10",fontSize: 12,colSpan: 3},
      {},
      {},
      {alignment: 'center',bold:true,text:"STA",fontSize: 12,colSpan: 2},
      {},
      {alignment: 'center',bold:true,text:"TEMİZ",fontSize: 12,colSpan:2},
      {},
   
      {alignment: 'center',bold:true,text:"TOPLAM TEDİYE",fontSize: 12,colSpan: 3},
      {},
      {},
    

   

];

header11= 
[  
      {bold:true, alignment: 'right',text:"Kupür",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text:"Kap",fontSize: 10,colSpan: 1},
      {alignment: 'right',text:"Paket",fontSize: 10,colSpan: 1},      
      {alignment: 'right',text:"Tutar",fontSize: 10,colSpan: 1},
      {alignment: 'right',text:"Kap",fontSize: 10,colSpan: 1},
      {alignment: 'right',text:"Paket",fontSize: 10,colSpan: 1},      
      {alignment: 'right',text:"Tutar",fontSize: 10,colSpan: 1},  
      {alignment: 'right',text:"Paket",fontSize: 10,colSpan: 1},      
      {alignment: 'right',text:"Tutar",fontSize: 10,colSpan: 1},  
      {alignment: 'right',text:"Paket",fontSize: 10,colSpan: 1},      
      {alignment: 'right',text:"Tutar",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text:"Kap",fontSize: 10,colSpan: 1},
      {alignment: 'right',text:"Paket",fontSize: 10,colSpan: 1},      
      {alignment: 'right',text:"Tutar",fontSize: 10,colSpan: 1}, 
   
   


];
header12= 
[  
      {bold:true,alignment: 'right',text:"200",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[1] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[2] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[3] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[4] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[5] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[6] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[7] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[8] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[9] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[10] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[11] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[12] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[13] ,fontSize: 10,colSpan: 1}, 

   


];

header13= 
[  
      {bold:true,alignment: 'right',text:"100",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[14] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[15] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[16] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[17] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[18] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[19] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[20] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[21] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[22] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[23] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[24] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[25] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[26] ,fontSize: 10,colSpan: 1},   
   


];

header14= 
[  
      {bold:true,alignment: 'right',text:"50",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[27] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[28] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[29] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[30] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[31] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[32] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[33] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[34] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[35] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[36] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[37] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[38] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[39] ,fontSize: 10,colSpan: 1},   
   
   


];

header15= 
[  
      {bold:true,alignment: 'right',text:"20",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[40] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[41] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[42] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[43] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[44] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[45] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[46] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[47] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[48] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[49] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[50] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[51] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[52] ,fontSize: 10,colSpan: 1}, 
    
   


];


header16= 
[  
      {bold:true,alignment: 'right',text:"10",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[53] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[54] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[55] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[56] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[57] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[58] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[59] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[60] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[61] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[62] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[63] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[64] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[65] ,fontSize: 10,colSpan: 1},   
 
   


];


header17= 
[  
      {bold:true,alignment: 'right',text:"5",fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[66] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[67] ,fontSize: 10,colSpan: 1},      
      {alignment: 'right',text: check98[68] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[69] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[70] ,fontSize: 10,colSpan: 1},   
      {alignment: 'right',text: check98[71] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[72] ,fontSize: 10,colSpan: 1},    
      {alignment: 'right',text: check98[73] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[74] ,fontSize: 10,colSpan: 1}, 
      {alignment: 'right',text: check98[75] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[76] ,fontSize: 10,colSpan: 1},
      {alignment: 'right',text: check98[77] ,fontSize: 10,colSpan: 1},     
      {alignment: 'right',text: check98[78] ,fontSize: 10,colSpan: 1}, 
    


];

header18= 
[  
      {bold:true, alignment: 'right',text:"Toplam",     fontSize: 10,colSpan: 1}, 
      {bold:true, alignment: 'right',text: check98[79] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[80] ,fontSize: 10,colSpan: 1},      
      {bold:true, alignment: 'right',text: check98[81] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[82] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[83] ,fontSize: 10,colSpan: 1},   
      {bold:true, alignment: 'right',text: check98[84] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[85] ,fontSize: 10,colSpan: 1},    
      {bold:true, alignment: 'right',text: check98[86] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[87] ,fontSize: 10,colSpan: 1}, 
      {bold:true, alignment: 'right',text: check98[88] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[89] ,fontSize: 10,colSpan: 1},
      {bold:true, alignment: 'right',text: check98[90] ,fontSize: 10,colSpan: 1},     
      {bold:true, alignment: 'right',text: check98[91] ,fontSize: 10,colSpan: 1}, 
 
   


];

header19= 
[  
   
      {bold:true, alignment: 'right',text:"",fontSize: 12,colSpan: 3,border:[false,false,false,false]},
      {},
      {},
      {bold:true, alignment: 'left',text:"Toplam Temiz Tediye",fontSize: 12,colSpan: 5},
      {}, 
      {},
      {},
      {},
   
      {bold:true, alignment: 'right',text: "Paket:",fontSize: 12,colSpan: 1,border:[true,true,false,true]},
      {bold:true, alignment: 'right',text: check98[87],fontSize: 12,colSpan: 1,border:[false,true,false,true]},
      {bold:true, alignment: 'right',text: "Tutar:",fontSize: 12,colSpan: 1,border:[true,true,false,true]},
      {bold:true, alignment: 'right',text: check98[88],fontSize: 12,colSpan:3,border:[false,true,true,true]},        
      {},
      {},    
   

];


header20= 
[  
   
      {bold:true, alignment: 'right',text:"",fontSize: 12,colSpan: 3,border:[false,false,false,false]},
      {},
      {},
      {bold:true, alignment: 'left',text:"Toplam Sayılmamış Tediye", fontSize: 12,colSpan:3},
      {}, 
      {},
      {bold:true, alignment: 'right',text: "Kap:",fontSize: 12, colSpan: 1,border:[true,true,false,true]},
      {bold:true, alignment: 'right',text: sayılmamıstoplamkap, fontSize: 12,colSpan: 1,border:[false,true,false,true]},
   
      {bold:true, alignment: 'right',text: "Paket:",fontSize: 12, colSpan: 1,border:[true,true,false,true]},
      {bold:true, alignment: 'right',text: sayılmamıstoplampaket, fontSize: 12,colSpan: 1,border:[false,true,false,true]},
      {bold:true, alignment: 'right',text: "Tutar:",fontSize: 12, colSpan: 1,border:[true,true,false,true]},
      {bold:true, alignment: 'right',text: sayılmamıstoplamtutar, fontSize: 12,colSpan:3,border:[false,true,true,true]},    
      {},
      {},    
   

];



bodydata.push(datename);
   bodydata.push(header9);
   bodydata.push(header1);
 
   bodydata.push(header2);
   bodydata.push(header3);
   bodydata.push(header4);

   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header8);
   bodydata.push(header10);
   bodydata.push(header11);
   bodydata.push(header12);
   bodydata.push(header13);
   bodydata.push(header14);
   bodydata.push(header15);
   bodydata.push(header16);
   bodydata.push(header17);
   bodydata.push(header18);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header19);
   bodydata.push(header20);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header1a);
   bodydata.push(header6);
   bodydata.push(header7);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(header5);
   bodydata.push(bilginotu);


   yazdir2(check78,contentdata);

});

/////////////////////////////pdf yazdırma /////////////////////////////////
function yazdir2(data,contentdata){
  
 font_size=8;
 datas=[];
   data.forEach((item) => {
   if(item==0){
     datas.push("");
 
   }else{
 
 datas.push(item.toLocaleString('tr'));
 
   }
 });
 
 
      
   var docDefinition = {
     
     info: {
    title: 'TCMB ANKARA ŞUBESİ TAHSİLAT GİŞESİ',
    author: 'Başvenedar Yardımcısı',
    subject: 'Tahsilat Dökümü',
    keywords: 'Tahsilat',
 
   },
   pageSize: 'A4',   
   content:  'Şube Vezne Servisi tarafından üretilmektedir.',
 
  // by default we use portrait, you can change it to landscape if you wish
    pageOrientation: 'landscape',
     content: contentdata
 
  
 };
 
 // pdfMake.createPdf(docDefinition).print();
 // const pdfDocGenerator = pdfMake.createPdf(docDefinition);
 // $('#pdfsecici').attr('data',pdfDocGenerator );
 myFunction7();
 
 const targetElement = document.querySelector('pdfdiv');
     const pdfDocGenerator = pdfMake.createPdf(docDefinition);
     pdfDocGenerator.getBuffer(function (buffer) {
         const dataUrl = URL.createObjectURL(new Blob([buffer], {
             type: "application/pdf"
         }));
         $('#pdfsecici').attr('data',dataUrl);
         // iframe.src = dataUrl;
         // iframe.width = "500px";
         // iframe.height = "1200px";
      
        
     });
 
     $('html, body').animate({
     scrollTop: $("body").offset().top
 }, 1000);
 
 }
 /////////////////////////////pdf yazdırma sonu ////////////////////////////

$("#yazdirtediyelist, #yazdirtediyelist1").on('click', function() {


   var check58=[0];// temiz cıkıslar datası
   var check68=[];// banka isimleri
   var check78=[0];// tediyeler datası
   var check88=[0]; //çıkışlar  datası
   var check98=[0]; //geneltoplamlar  datası

   var checksutun=[0,0,0,0];
   var checkkupur=[0,0,0,0,0,0];
   var sayılmamıstoplamkap =$("#geneltoplamkalanalt4").text();
   var sayılmamıstoplampaket =$("#geneltoplamkalanalt5").text();
   var sayılmamıstoplamtutar =$("#geneltoplamkalanalt6").text();
   var date =$("#date").text();
   
   $("#anababa .Banka1").each(function() {
      var serdar=$(this).text();  
     
        check68.push(serdar);
          
   });

   $("#anababa .checkstr").each(function() {
     
       var serdar=$(this).text();  
       serdar=$.trim(serdar);
      
             check78.push(serdar);
          

   });

   $(".param").each(function() {
      var serdar=$(this).text();  
     
        check88.push(serdar);
          
   });

   $(".usercontrol").each(function() {
   var serdar=$(this).val();  
   check58.push(serdar);
     
   });

            
   $(".geneltoplam").each(function() {
      var serdar=$(this).text();  
     
        check98.push(serdar);

   });
          console.log(check68);
          console.log(check78);
          console.log(check88.length);
          console.log(check98.length);       
          console.log(check58);
          console.log(check58.length);

            var umut=1
            $(".umut_t").each(function() {
            $(this).text(check58[umut]); 
            umut=umut+1
           
            });   

$("#umut_ttoplam1").text($("#topcikis1").text());
$("#umut_ttoplam2").text($("#topcikis2").text());
$("#umut_ttoplam3").text($("#topcikis3").text());

$("#umut_ttoplam1").each(function() {// 0 kontrolü

if($(this).text()=="0"){
$(this).text("");
}

});
$("#umut_ttoplam2").each(function() {// 0 kontrolü

if($(this).text()=="0"){
$(this).text("");
}

});
$("#umut_ttoplam3").each(function() {// 0 kontrolü

if($(this).text()=="0"){
$(this).text("");
}

});

if ($("#umut_ttoplam1").text()==""){
   $("#temiz1row").hide()

}else{
  $("#temiz1row").removeAttr("style");

};

if ($("#umut_ttoplam2").text()==""){
   $("#temiz2row").hide()

}else{
  $("#temiz2row").removeAttr("style");

};
if ($("#umut_ttoplam3").text()==""){
   $("#temiz3row").hide()

}else{
  $("#temiz3row").removeAttr("style");

};




            umut=4
            $(".umut").each(function() {

           
          
             if(umut>24){
                 umut=umut+1
                return false;
             }

            
            $(this).text(check88[umut]); 
           umut=umut+1

            });

              $(".umut").each(function() { // 0 kontrolü

               if($(this).text()=="0"){
                  $(this).text("");
               }

              });

                $(".umut_t").each(function() {// 0 kontrolü

               if($(this).text()=="0"){
                  $(this).text("");
               }

              });

$("#1umutalt1").text(check98[1]);
$("#1umutalt2").text(check98[4]); 

$("#1umutalt5").text(check98[14]);
$("#1umutalt6").text(check98[17]);

$("#1umutalt9").text(check98[27]);
$("#1umutalt10").text(check98[30]);     

$("#1umutalt13").text(check98[40]);
$("#1umutalt14").text(check98[43]);

$("#1umutalt17").text(check98[53]);
$("#1umutalt18").text(check98[56]); 

$("#1umutalt21").text(check98[66]);
$("#1umutalt22").text(check98[69]); 

$("#1umutalt25").text(check98[79]);
$("#1umutalt26").text(check98[82]); 

$("#2umutalt1").text(check98[2]);
$("#2umutalt2").text(check98[5]); 
$("#2umutalt3").text(check98[7]);
$("#2umutalt4").text(check98[9]); 

$("#2umutalt5").text(check98[15]);
$("#2umutalt6").text(check98[18]);
$("#2umutalt7").text(check98[20]);
$("#2umutalt8").text(check98[22]); 

$("#2umutalt9").text(check98[28]);
$("#2umutalt10").text(check98[31]); 
$("#2umutalt11").text(check98[33]);
$("#2umutalt12").text(check98[35]); 

$("#2umutalt13").text(check98[41]);
$("#2umutalt14").text(check98[44]); 
$("#2umutalt15").text(check98[46]);
$("#2umutalt16").text(check98[48]);

$("#2umutalt17").text(check98[54]);
$("#2umutalt18").text(check98[57]);
$("#2umutalt19").text(check98[59]);
$("#2umutalt20").text(check98[61]);

$("#2umutalt21").text(check98[67]);
$("#2umutalt22").text(check98[70]); 
$("#2umutalt23").text(check98[72]);
$("#2umutalt24").text(check98[74]);

$("#2umutalt25").text(check98[80]);
$("#2umutalt26").text(check98[83]); 
$("#2umutalt27").text(check98[85]);
$("#2umutalt28").text(check98[87]);

 
$("#3umutalt1").text(check98[3]);
$("#3umutalt2").text(check98[6]); 
$("#3umutalt3").text(check98[8]);
$("#3umutalt4").text(check98[10]); 

$("#3umutalt5").text(check98[16]);
$("#3umutalt6").text(check98[19]);
$("#3umutalt7").text(check98[21]);
$("#3umutalt8").text(check98[23]);

$("#3umutalt9").text(check98[29]);
$("#3umutalt10").text(check98[32]); 
$("#3umutalt11").text(check98[34]);
$("#3umutalt12").text(check98[36]); 

$("#3umutalt13").text(check98[42]);
$("#3umutalt14").text(check98[45]); 
$("#3umutalt15").text(check98[47]);
$("#3umutalt16").text(check98[49]);

$("#3umutalt17").text(check98[55]);
$("#3umutalt18").text(check98[58]);
$("#3umutalt19").text(check98[60]);
$("#3umutalt20").text(check98[62]);

$("#3umutalt21").text(check98[68]);
$("#3umutalt22").text(check98[71]); 
$("#3umutalt23").text(check98[73]);
$("#3umutalt24").text(check98[75]);

$("#3umutalt25").text(check98[81]);
$("#3umutalt26").text(check98[84]); 
$("#3umutalt27").text(check98[86]);
$("#3umutalt28").text(check98[88]);


$("#4umut1").text(check98[13]);
$("#4umut2").text(check98[26]); 
$("#4umut3").text(check98[39]);
$("#4umut4").text(check98[52]);
$("#4umut5").text(check98[65]); 
$("#4umut6").text(check98[78]);
$("#4umut7").text(check98[91]);

$("#5umut1").text($("#tahsilatkasa1").text());
$("#5umut2").text($("#tahsilatkasa2").text()); 
$("#5umut3").text($("#tahsilatkasa3").text());
$("#5umut4").text($("#tahsilatkasa4").text());
$("#5umut5").text($("#tahsilatkasa5").text()); 
$("#5umut6").text($("#tahsilatkasa6").text());
$("#5umut7").text($("#tahsilatkasa7").text());

         /////////kupür control//////////////////

            if(check98[12]!==0) // 200
            {
            checkkupur[0]=1;

            }
            if(check98[25]!==0) //100
            {
            checkkupur[1]=1;

            }
            if(check98[38]!==0) //50
            {
            checkkupur[2]=1;

            }
            if(check98[51]!==0)//20
            {
            checkkupur[3]=1;

            }
            if(check98[64]!==0)//10
            {
            checkkupur[4]=1;

            }
            if(check98[77]!==0)//5
            {
            checkkupur[5]=1;

            }
         ////////////////////////////////////////
var checksayi=[];
         /////////ST-20 CONTROL//////////////////
         if(check98[79]!=="")
            {
               checksutun[0]=1;
               checksayi.push("ST-20");
   
            }
         ////////////////////////////////////////

         /////////ST-10 CONTROL//////////////////
         if(check98[82]!=="")
            {
               checksutun[1]=1;
               checksayi.push("ST-10");
   
            }
         ////////////////////////////////////////

         /////////SA CONTROL/////////////////////
         if( check98[85]!=="")
            {
               checksutun[2]=1;
                checksayi.push("SA (Paket)");
   
            }
         ////////////////////////////////////////

         ////////TEMİZ CONTROL///////////////////
         if(check98[87]!=="")
            {
               checksutun[3]=1;
               checksayi.push("Temiz (Paket)");
   
            }
         ////////////////////////////////////////
controlsayi= checksutun[0]+checksutun[1]+checksutun[2]+checksutun[3];
console.log(controlsayi);
console.log(checksayi);

var dortbir="";
var dortiki="";
var dortuc="";
var dortdort="";

var ucbir="";
var uciki="";
var ucuc="";

var ikibir="";
var ikiiki="";

var birbir="";


if (controlsayi==4){

   dortbir=checksayi[0];
   dortiki=checksayi[1];
   dortuc= checksayi[2];
   dortdort=checksayi[3];
console.log("controlsayi");

};

if (controlsayi==3){

   ucbir=checksayi[0];
   uciki=checksayi[1];
   ucuc= checksayi[2];


};

if (controlsayi==2){

   ikibir=checksayi[0];
   ikiiki=checksayi[1];


};

if (controlsayi==1){

 birbir=checksayi[0];

};




console.log(checkkupur);
console.log(checksutun);
 
var kx=0
var carpan =91
var clasname=""
  $('#umutanametin').empty();

check68.forEach((item) => {
   var esascarpan=kx*carpan;
   if (kx==7){
clasname="breakafter";

   }else{

     clasname=""; 
   }
var anametin=
        '<tr  style=" font-weight: bold; text-align: center; font-size:16;  ">'+
        '<td style="font-size:small;" scope="col" class="border-bottom-0">'+ item+ '</td>'+ //<!-- BANKA İSMİ -->

        '<td style="border-right: 1px solid #818182;" class="colspan1">'+check78[1+esascarpan]+'</td>'+ //<!-- 1  -->
        '<td style="border-right: 1px solid #818182;" class="colspan2">'+check78[4+esascarpan]+'</td>'+ //<!-- 2  -->
        '<td style="border-right: 1px solid #818182;" class="colspan3">'+check78[7+esascarpan]+'</td>'+ //<!-- 3  -->
        '<td style="border-right: 1px solid #818182;" class="colspan4">'+check78[9+esascarpan]+'</td>'+ //<!-- 4  -->
        '<td style="border-right: 1px solid #818182;" class="colspan5">'+check78[14+esascarpan]+'</td>'+ //<!-- 5  -->
        '<td style="border-right: 1px solid #818182;" class="colspan6">'+check78[17+esascarpan]+'</td>'+ //<!-- 6  -->
        '<td style="border-right: 1px solid #818182;" class="colspan7">'+check78[20+esascarpan]+'</td>'+ //<!-- 7  -->
        '<td style="border-right: 1px solid #818182;" class="colspan8">'+check78[22+esascarpan]+'</td>'+ //<!-- 8  -->
        '<td style="border-right: 1px solid #818182;" class="colspan9">'+check78[27+esascarpan]+'</td>'+ //<!-- 9  -->
        '<td style="border-right: 1px solid #818182;" class="colspan10">'+check78[30+esascarpan]+'</td>'+ //<!-- 10 -->
        '<td style="border-right: 1px solid #818182;" class="colspan11">'+check78[33+esascarpan]+'</td>'+ //<!-- 11 -->
        '<td style="border-right: 1px solid #818182;" class="colspan12">'+check78[35+esascarpan]+'</td>'+ //<!-- 12 -->
        '<td style="border-right: 1px solid #818182;" class="colspan13">'+check78[40+esascarpan]+'</td>'+ //<!-- 13 -->
        '<td style="border-right: 1px solid #818182;" class="colspan14">'+check78[43+esascarpan]+'</td>'+ //<!-- 14 -->
        '<td style="border-right: 1px solid #818182;" class="colspan15">'+check78[46+esascarpan]+'</td>'+ //<!-- 15 -->
        '<td style="border-right: 1px solid #818182;" class="colspan16">'+check78[48+esascarpan]+'</td>'+ //<!-- 16 -->
        '<td style="border-right: 1px solid #818182;" class="colspan17">'+check78[53+esascarpan]+'</td>'+ //<!-- 17 -->
        '<td style="border-right: 1px solid #818182;" class="colspan18">'+check78[56+esascarpan]+'</td>'+ //<!-- 18 -->
        '<td style="border-right: 1px solid #818182;" class="colspan19">'+check78[59+esascarpan]+'</td>'+ //<!-- 19 -->
        '<td style="border-right: 1px solid #818182;" class="colspan20">'+check78[61+esascarpan]+'</td>'+ //<!-- 20 -->
        '<td style="border-right: 1px solid #818182;" class="colspan21">'+check78[66+esascarpan]+'</td>'+ //<!-- 21 -->
        '<td style="border-right: 1px solid #818182;" class="colspan22">'+check78[69+esascarpan]+'</td>'+ //<!-- 22 -->
        '<td style="border-right: 1px solid #818182;" class="colspan23">'+check78[72+esascarpan]+'</td>'+ //<!-- 23 -->
        '<td style="border-right: 1px solid #818182;" class="colspan24">'+check78[74+esascarpan]+'</td>'+ //<!-- 24 -->
        '<td style="border-right: 1px solid #818182;" class="colspan25">'+check78[79+esascarpan]+'</td>'+ //<!-- 25 -->
        '<td style="border-right: 1px solid #818182;" class="colspan26">'+check78[82+esascarpan]+'</td>'+ //<!-- 26 -->
        '<td style="border-right: 1px solid #818182;" class="colspan27">'+check78[85+esascarpan]+'</td>'+ //<!-- 27 -->
        '<td  class="colspan28">'+check78[87+esascarpan]+'</td>'+ //<!-- 28 -->
        '</tr>'+
        '<tr style="border-top: 1px solid #818182; font-size:x-small; font-weight: bold; text-align: center; ">'+
        '<td class="border-top-0" rowspan="2"scope="col" style="align-content: center; font-size:small; font-weight: bold;">'+ check78[91+esascarpan]+'</td>'+ //<!-- TUTAR  -->
        '<td style="border-right: 1px solid #818182;" class="colspan1" >'+check78[3+esascarpan]+'</td>'+ //<!-- 1  -->
        '<td style="border-right: 1px solid #818182;" class="colspan2" >'+check78[6+esascarpan]+'</td>'+ //<!-- 2  -->
        '<td style="border-right: 1px solid #818182;" class="colspan3" >'+check78[8+esascarpan]+'</td>'+ //<!-- 3  -->
        '<td style="border-right: 1px solid #818182;" class="colspan4" >'+check78[10+esascarpan]+'</td>'+ //<!-- 4  -->
        '<td style="border-right: 1px solid #818182;" class="colspan5" >'+check78[16+esascarpan]+'</td>'+ //<!-- 5  -->
        '<td style="border-right: 1px solid #818182;" class="colspan6" >'+check78[19+esascarpan]+'</td>'+ //<!-- 6  -->
        '<td style="border-right: 1px solid #818182;" class="colspan7" >'+check78[21+esascarpan]+'</td>'+ //<!-- 7  -->
        '<td style="border-right: 1px solid #818182;" class="colspan8" >'+check78[23+esascarpan]+'</td>'+ //<!-- 8  -->
        '<td style="border-right: 1px solid #818182;" class="colspan9" >'+check78[29+esascarpan]+'</td>'+ //<!-- 9  -->
        '<td style="border-right: 1px solid #818182;" class="colspan10" >'+check78[32+esascarpan]+'</td>'+ //<!-- 10 -->
        '<td style="border-right: 1px solid #818182;" class="colspan11" >'+check78[34+esascarpan]+'</td>'+ //<!-- 11 -->
        '<td style="border-right: 1px solid #818182;" class="colspan12" >'+check78[36+esascarpan]+'</td>'+ //<!-- 12 -->
        '<td style="border-right: 1px solid #818182;" class="colspan13" >'+check78[42+esascarpan]+'</td>'+ //<!-- 13 -->
        '<td style="border-right: 1px solid #818182;" class="colspan14" >'+check78[45+esascarpan]+'</td>'+ //<!-- 14 -->
        '<td style="border-right: 1px solid #818182;" class="colspan15" >'+check78[47+esascarpan]+'</td>'+ //<!-- 15 -->
        '<td style="border-right: 1px solid #818182;" class="colspan16" >'+check78[49+esascarpan]+'</td>'+ //<!-- 16 -->
        '<td style="border-right: 1px solid #818182;" class="colspan17" >'+check78[55+esascarpan]+'</td>'+ //<!-- 17 -->
        '<td style="border-right: 1px solid #818182;" class="colspan18" >'+check78[58+esascarpan]+'</td>'+ //<!-- 18 -->
        '<td style="border-right: 1px solid #818182;" class="colspan19" >'+check78[60+esascarpan]+'</td>'+ //<!-- 19 -->
        '<td style="border-right: 1px solid #818182;" class="colspan20" >'+check78[62+esascarpan]+'</td>'+ //<!-- 20 -->
        '<td style="border-right: 1px solid #818182;" class="colspan21" >'+check78[68+esascarpan]+'</td>'+ //<!-- 21 -->
        '<td style="border-right: 1px solid #818182;" class="colspan22" >'+check78[71+esascarpan]+'</td>'+ //<!-- 22 -->
        '<td style="border-right: 1px solid #818182;" class="colspan23" >'+check78[73+esascarpan]+'</td>'+ //<!-- 23 -->
        '<td style="border-right: 1px solid #818182;" class="colspan24" >'+check78[75+esascarpan]+'</td>'+ //<!-- 24 -->
        '<td style="border-right: 1px solid #818182;" class="colspan25" >'+check78[81+esascarpan]+'</td>'+ //<!-- 25 -->
        '<td style="border-right: 1px solid #818182;" class="colspan26" >'+check78[84+esascarpan]+'</td>'+ //<!-- 26 -->
        '<td style="border-right: 1px solid #818182;" class="colspan27" >'+check78[86+esascarpan]+'</td>'+ //<!-- 27 -->
        '<td style="border-right: 1px solid #818182;" class="colspan28" >'+check78[88+esascarpan]+'</td>'+ //<!-- 28 -->
        '</tr>'+
        '<tr style="border-top: 1px solid #818182; font-size:small; font-weight: bold; text-align: center;  ">'+
        '<td style="border-right: 1px solid #818182;" class="1colspan" colspan="4" scope="col">'+check78[13+esascarpan]+'</td>'+ // <!-- 1  -->
        '<td style="border-right: 1px solid #818182;" class="2colspan" colspan="4" scope="col">'+check78[26+esascarpan]+'</td>'+ // <!-- 2  -->
        '<td style="border-right: 1px solid #818182;" class="3colspan" colspan="4" scope="col">'+check78[39+esascarpan]+'</td>'+ // <!-- 3  -->
        '<td style="border-right: 1px solid #818182;" class="4colspan" colspan="4" scope="col">'+check78[52+esascarpan]+'</td>'+ // <!-- 4  -->
        '<td style="border-right: 1px solid #818182;" class="5colspan" colspan="4" scope="col">'+check78[65+esascarpan]+'</td>'+ // <!-- 5  -->
        '<td style="border-right: 1px solid #818182;" class="6colspan" colspan="4" scope="col">'+check78[78+esascarpan]+'</td>'+ // <!-- 6  -->
        '<td class="7colspan"  style="inset:;" colspan="4" scope="col">'+check78[91+esascarpan]+'</td>'+ // <!-- 7  -->
        '</tr>'+
        '<tr class=" '+clasname+'" style="height: 8px;  "> <td style="background-color:rgb(95, 95, 95);" colspan="29" scope="col" class="colspan29 border-0"></td></tr>';
         $('#umutanametin').append(anametin);
         kx=kx+1;

});


// ------------------------------------- ////////////
var sayac=29
var count1=4
var count2=4
var count3=4
var count4=4

 $(".colspan1").css("display","");
 $(".colspan2").css("display","");
 $(".colspan3").css("display","");
 $(".colspan4").css("display","");
 $(".colspan5").css("display","");
 $(".colspan6").css("display","");
 $(".colspan7").css("display","");
 $(".colspan8").css("display","");
 $(".colspan9").css("display","");
$(".colspan10").css("display","");
$(".colspan11").css("display","");
$(".colspan12").css("display","");
$(".colspan13").css("display","");
$(".colspan14").css("display","");
$(".colspan15").css("display","");
$(".colspan16").css("display","");
$(".colspan17").css("display","");
$(".colspan18").css("display","");
$(".colspan19").css("display","");
$(".colspan20").css("display","");
$(".colspan21").css("display","");
$(".colspan22").css("display","");
$(".colspan23").css("display","");
$(".colspan24").css("display","");
$(".colspan25").css("display","");
$(".colspan26").css("display","");
$(".colspan27").css("display","");
$(".colspan28").css("display","");

$(".colspan29").attr('colspan',29);

$(".1colspan").attr('colspan',4);
$(".2colspan").attr('colspan',4);
$(".3colspan").attr('colspan',4);
$(".4colspan").attr('colspan',4);
$(".5colspan").attr('colspan',4);
$(".6colspan").attr('colspan',4);
$(".7colspan").attr('colspan',4);

$(".1colspan").css("display","");
$(".2colspan").css("display","");
$(".3colspan").css("display","");
$(".4colspan").css("display","");
$(".5colspan").css("display","");
$(".6colspan").css("display","");
$(".7colspan").css("display","");




// ------------------------------------- ////////////

if ( $("#3umutalt1").text()==""){
            sayac=sayac-1;
            count1=count1-1,
  
   $(".colspan1").hide();
   $(".1colspan").attr('colspan',count1);
   $(".colspan29").attr('colspan',sayac);

}   else{

 
};

// ------------------------------------- ////////////

if ( $("#3umutalt2").text()==""){
            sayac=sayac-1;
            count1=count1-1;
      $(".colspan2").hide();
   $(".1colspan").attr('colspan',count1);
   $(".colspan29").attr('colspan',sayac);

  }else{
  
  }; 

// ------------------------------------- ////////////

if ( $("#3umutalt3").text()==""){
         sayac=sayac-1;
         count1=count1-1
         $(".colspan3").hide();
         $(".1colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);
      
    

}else{
  
};

// ------------------------------------- ////////////

if ( $("#3umutalt4").text()==""){
             sayac=sayac-1;       
         $(".colspan4").hide();
         if(count1==1){$(".1colspan").hide();}
         
         $(".colspan29").attr('colspan',sayac);  
          count1=count1-1;
      $(".1colspan").attr('colspan',count1);
}else{
   
};
   
// ------------------------------------- ////////////
count1=4;
if ( $("#3umutalt5").text()==""){
  
        
         sayac=sayac-1;
         count1=count1-1
         $(".colspan5").hide();
         $(".2colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{

};
   
// ------------------------------------- ////////////

if ( $("#3umutalt6").text()==""){
   
         sayac=sayac-1;
         count1=count1-1
         $(".colspan6").hide();
         $(".2colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
    
};
   
// ------------------------------------- ////////////

if ( $("#3umutalt7").text()==""){
     
         sayac=sayac-1;
         count1=count1-1
         $(".colspan7").hide();
         $(".2colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
  
};
   
// ------------------------------------- ////////////

if ( $("#3umutalt8").text()==""){

        sayac=sayac-1;       
         $(".colspan8").hide();
         if(count1==1){$(".2colspan").hide();}
         $(".colspan29").attr('colspan',sayac);  
          count1=count1-1;
$(".2colspan").attr('colspan',count1);
}else{
    
};
// ------------------------------------- ////////////
count1=4;
if ( $("#3umutalt9").text()==""){
 
         sayac=sayac-1;
         count1=count1-1
         $(".colspan9").hide();
         $(".3colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
    
};
   // ------------------------------------- ////////////
if ($("#3umutalt10").text()==""){
   
         
         sayac=sayac-1;
         count1=count1-1
         $(".colspan10").hide();
         $(".3colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
   
}; 
   // ------------------------------------- ////////////
if ($("#3umutalt11").text()==""){
 
         sayac=sayac-1;
         count1=count1-1
         $(".colspan11").hide();
         $(".3colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
   
};
   // ------------------------------------- ////////////
if ($("#3umutalt12").text()==""){

           sayac=sayac-1;       
         $(".colspan12").hide();
          if(count1==1){$(".3colspan").hide();}
         $(".colspan29").attr('colspan',sayac);  
          count1=count1-1;
    $(".3colspan").attr('colspan',count1);
}else{
  
};
count1=4;
   // ------------------------------------- ////////////
if ($("#3umutalt13").text()==""){
    
         sayac=sayac-1;
         count1=count1-1
         $(".colspan13").hide();
         $(".4colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
   

};
   // ------------------------------------- ////////////
if ($("#3umutalt14").text()==""){
 
         sayac=sayac-1;
         count1=count1-1
         $(".colspan14").hide();
         $(".4colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);  
 
}else{
     
}; 
   // ------------------------------------- ////////////
if ($("#3umutalt15").text()==""){
     
          sayac=sayac-1;
         count1=count1-1
         $(".colspan15").hide();
         $(".4colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);  

}else{
      
};
   // ------------------------------------- ////////////
if ($("#3umutalt16").text()==""){

          sayac=sayac-1;       
         $(".colspan16").hide();
         if(count1==1){$(".4colspan").hide();}
         $(".colspan29").attr('colspan',sayac);  
          count1=count1-1;
    $(".4colspan").attr('colspan',count1);
}else{
       
};
   // ------------------------------------- ////////////
   count1=4;
if ($("#3umutalt17").text()==""){
    
         sayac=sayac-1;
         count1=count1-1
         $(".colspan17").hide();
         $(".5colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);   

 
}else{
      
};
   // ------------------------------------- ////////////
if ($("#3umutalt18").text()==""){
    
         sayac=sayac-1;
         count1=count1-1
         $(".colspan18").hide();
         $(".5colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);     

}else{

};
 // ------------------------------------- ////////////
if ($("#3umutalt19").text()==""){
   
             sayac=sayac-1;
         count1=count1-1
         $(".colspan19").hide();
         $(".5colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac); 

}else{
    
};
   // ------------------------------------- ////////////
if ($("#3umutalt20").text()==""){
         sayac=sayac-1;       
         $(".colspan20").hide();
          if(count1==1){$(".5colspan").hide();}
         $(".colspan29").attr('colspan',sayac);

          count1=count1-1;
          $(".5colspan").attr('colspan',count1);
}else{
   
};
count1=4;
   // ------------------------------------- ////////////
if ($("#3umutalt21").text()==""){

         sayac=sayac-1;
         count1=count1-1
         $(".colspan21").hide();
         $(".6colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);

}else{
   
};
   // ------------------------------------- ////////////
if ($("#3umutalt22").text()==""){
  
          sayac=sayac-1;
         count1=count1-1
         $(".colspan22").hide();
         $(".6colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);       

}else{
 
}; 
   // ------------------------------------- ////////////
if ($("#3umutalt23").text()==""){
  
         sayac=sayac-1;
         count1=count1-1
         $(".colspan23").hide();
         $(".6colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);      


}else{
   
};
   // ------------------------------------- ////////////
if ($("#3umutalt24").text()==""){
         sayac=sayac-1;     
          
         $(".colspan24").hide();

          if(count1==1){$(".6colspan").hide();}
         $(".colspan29").attr('colspan',sayac);
           
          count1=count1-1;
          $(".6colspan").attr('colspan',count1);
}else{
   
};
   // ------------------------------------- ////////////
   count1=4;
if ($("#3umutalt25").text()==""){

         sayac=sayac-1;
         count1=count1-1
         $(".colspan25").hide();
         $(".7colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);  



}else{

};
   // ------------------------------------- ////////////
if ($("#3umutalt26").text()==""){

         sayac=sayac-1;
         count1=count1-1
         $(".colspan26").hide();
         $(".7colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac); 



}else{
    
}; 
   // ------------------------------------- ////////////
if ($("#3umutalt27").text()==""){
    
        sayac=sayac-1;
         count1=count1-1
         $(".colspan27").hide();
         $(".7colspan").attr('colspan',count1);
         $(".colspan29").attr('colspan',sayac);       
       
   
}else{
  
};
   // ------------------------------------- ////////////
if ($("#3umutalt28").text()==""){
          sayac=sayac-1;       
         $(".colspan28").hide();
      if(count1==1){$(".7colspan").hide();}
         $(".colspan29").attr('colspan',sayac); 
          count1=count1-1;
 $(".7colspan").attr('colspan',count1);
}else{

};
// -------------------------------------////////////

var tek=0;
if ($("#4umut1").text()==""){
       tek=0;  
     
}else{
      tek=1; 
 
   $(".1colspan ").css("background-color", "#e6e4e4")
   $(".colspan1 ").css("background-color", "#e6e4e4")
   $(".colspan2 ").css("background-color", "#e6e4e4")
   $(".colspan3 ").css("background-color", "#e6e4e4")
   $(".colspan4 ").css("background-color", "#e6e4e4")

};

if ($("#4umut2").text()==""){

        
}else{

    if(tek==1){

   $(".2colspan").css("background-color", "#ffff");
   $(".colspan5").css("background-color", "#ffff");
   $(".colspan6").css("background-color", "#ffff");
   $(".colspan7").css("background-color", "#ffff");
   $(".colspan8").css("background-color", "#ffff");

    tek=0; 
    }else{

   $(".2colspan").css("background-color", "#e6e4e4");
   $(".colspan5").css("background-color", "#e6e4e4");
   $(".colspan6").css("background-color", "#e6e4e4");
   $(".colspan7").css("background-color", "#e6e4e4");
   $(".colspan8").css("background-color", "#e6e4e4");

      tek=1;
    }



};

if ($("#4umut3").text()==""){
         
}else{

   if(tek==1){

    $(".3colspan").css("background-color", "#ffff");
    $(".colspan9").css("background-color", "#ffff");
    $(".colspan10").css("background-color", "#ffff");
    $(".colspan11").css("background-color", "#ffff");
    $(".colspan12").css("background-color", "#ffff");

    tek=0; 
    }else{

    $(".3colspan").css("background-color", "#e6e4e4");
    $(".colspan9").css("background-color", "#e6e4e4");
    $(".colspan10").css("background-color", "#e6e4e4");
    $(".colspan11").css("background-color", "#e6e4e4");
    $(".colspan12").css("background-color", "#e6e4e4");

      tek=1;
    }

};

if ($("#4umut4").text()==""){
         
}else{
   if(tek==1){

    $(" .4colspan").css("background-color", "#ffff");
    $(" .colspan13").css("background-color", "#ffff");
    $(" .colspan14").css("background-color", "#ffff");
    $(" .colspan15").css("background-color", "#ffff");
    $(" .colspan16").css("background-color", "#ffff");

    tek=0; 
    }else{

    $(".4colspan").css("background-color", "#e6e4e4");
    $(".colspan13").css("background-color", "#e6e4e4");
    $(".colspan14").css("background-color", "#e6e4e4");
    $(".colspan15").css("background-color", "#e6e4e4");
    $(".colspan16").css("background-color", "#e6e4e4");

      tek=1;
    }
};

if ($("#4umut5").text()==""){
         
}else{
   if(tek==1){

    $(" .5colspan").css("background-color", "#ffff");
    $(" .colspan17").css("background-color", "#ffff");
    $(" .colspan18").css("background-color", "#ffff");
    $(" .colspan19").css("background-color", "#ffff");
    $(" .colspan20").css("background-color", "#ffff");

    tek=0; 
    }else{

    $(" .5colspan").css("background-color", "#e6e4e4");
    $(" .colspan17").css("background-color", "#e6e4e4");
    $(" .colspan18").css("background-color", "#e6e4e4");
    $(" .colspan19").css("background-color", "#e6e4e4");
    $(" .colspan20").css("background-color", "#e6e4e4");

      tek=1;
    }
};

if ($("#4umut6").text()==""){
         
}else{
   if(tek==1){

    $(" .6colspan").css("background-color", "#ffff");
    $(" .colspan21").css("background-color", "#ffff");
    $(" .colspan22").css("background-color", "#ffff");
    $(" .colspan23").css("background-color", "#ffff");
    $(" .colspan24").css("background-color", "#ffff");

    tek=0; 
    }else{

    $(" .6colspan").css("background-color", "#e6e4e4");
    $(" .colspan21").css("background-color", "#e6e4e4");
    $(" .colspan22").css("background-color", "#e6e4e4");
    $(" .colspan23").css("background-color", "#e6e4e4");
    $(" .colspan24").css("background-color", "#e6e4e4");

      tek=1;
    }
};

if ($("#5umut7").text()==""){
         
}else{
      if(tek==1){

    $(" .7colspan").css("background-color", "#ffff");
    $(" .colspan25").css("background-color", "#ffff");
    $(" .colspan26").css("background-color", "#ffff");
    $(" .colspan27").css("background-color", "#ffff");
    $(" .colspan28").css("background-color", "#ffff");

    tek=0; 
    }else{

    $(" .7colspan").css("background-color", "#e6e4e4");
    $(" .colspan25").css("background-color", "#e6e4e4");
    $(" .colspan26").css("background-color", "#e6e4e4");
    $(" .colspan27").css("background-color", "#e6e4e4");
    $(" .colspan28").css("background-color", "#e6e4e4");

      tek=1;
    }

};
  $("#tumliste th").css("background-color", "#e6e4e4");
 myFunction10();

 

//  pdfekle();       


                  


 });

 function pdfekle(){
//  alert($("#tumliste" ).outerHeight())
// alert($("#tumliste" ).outerWidth())
      // window.scrollTo(0, 0);
                        return new Promise(async (resolve, reject) => {
                                             console.log('create PDF function executed!');
                                             let element = document.getElementById('tumliste1');

                                                            let opt = {
                                                            margin:0.2,
                                                            filename: 'tediye.pdf',
                         
                                                            jsPDF: {unit: 'in', format: 'a4', orientation: 'Portrait', putTotalPages: true}
                                                            };

                                             try {
                                             const blob = await window.html2pdf().set(opt).from(element).outputPdf('blob', 'tediye_odemesi.pdf');
                                             const dataUrl = URL.createObjectURL(blob );
   //                                               var thePopup = window.open( dataUrl, "Member Listing", "menubar=1,location=0,height=700,width=700" );
   //  thePopup.print();
                                             $('#pdfsecicipdfqw').attr('data',dataUrl );
                                             $('#pdfdivpdfqw').attr("style", "display: block");
                                             window.print();
                                             resolve(blob);

                                             } catch (e) {
                                             reject(e);
                                             }
                        });

 };

 function printDiv(id) {
  const d = new Date();

  const optionsdate = {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour:"numeric",
  minute:"numeric",
  second:"numeric",
};
let textdate = d.toLocaleString("tr-TR", optionsdate);

      var contents = document.getElementById(id).innerHTML;
        var frame1 = document.createElement('iframe');
        frame1.name = "frame1";
        frame1.style.position = "absolute";
        frame1.style.top = "-1000000px";
        document.body.appendChild(frame1);
        var frameDoc = frame1.contentWindow ? frame1.contentWindow : frame1.contentDocument.document ? frame1.contentDocument.document : frame1.contentDocument;
        frameDoc.document.open();
        frameDoc.document.write("<html><head>\n\n                " +
            "<style type=\"text/css\" media=\"print\">\n                       " +
            "@page\n                    {\n                        " +  
         

                  // "size:A4;   /* auto is the initial value */\n                        " +
            "margin:5mm 5mm 5mm 5mm !important;  /* this affects the margin in the printer settings */\n    " +
            "                }\n\n                    html\n                    {\n    " +
            "                    background-color: #FFFFFF;\n         " +
            "           }\n\n                    body\n                " +
            "    {   font-family:\"Times New Roman\", Times, serif;\n             " +
            "           border: none ;\n                  " +
            "      margin: 0; /* margin you want for the content */\n                " +
            "    }\n           "+
                 "#printPageButton, #printPageButton1 {display: none; \n                        " +  
              "}\n" +
            "             </style><title></title></head><body><p id='date' style='text-align: right;'>"+textdate+"</p>".concat(contents, "</body>"));
        frameDoc.document.close();
        setTimeout(function () {
            window.frames["frame1"].focus();
            window.frames["frame1"].print();
            document.body.removeChild(frame1);
        }, 500);
        return false;
};

