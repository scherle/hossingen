/* 🎙️ Deine Sätze: Ausdrücke, die Spieler selbst aufnehmen können (js/stimme.js), und die Sätze der Geschichte (Tobi, Sprecher-Links im Admin).
   k = fester Schlüssel (steht so in der Tabelle stimme, nie ändern, neue hinten mit neuem Schlüssel), t = Text, m = Moment im Spiel:
   jubel (Treffer, jedes sfx('jubel')), aerger (Daneben, jedes sfx('aww')), anfeuern (Spielstart), rekord (neuer Rekord auf der Ergebnisseite),
   dazu Rufe für einzelne Spiele (s = Spiel, m = Moment, ausgelöst mit Stimme.moment(m, s) an der Stelle im Spiel).
   Wird auch von admin.html geladen (Sprecher-Link: Sätze auswählen). */
var STIMM_SAETZE = [
  {g: '🎉 Jubel und Treffer', m: 'jubel', l: [['j1', 'Jawoll!'], ['j2', 'Des isch a Treffer!'], ['j3', 'Subber!'], ['j4', 'Sauber, Kerle!'], ['j5', 'Hanoi, wie hosch des gmacht?'], ['j6', 'Ja leck mi am Ärmel, isch des guat!'], ['j7', 'Des hosch fei schee gmacht!']]},
  {g: '😤 Ärger und Daneben', m: 'aerger', l: [['a1', 'Heilandsack!'], ['a2', 'Kruzifix nomol!'], ['a3', 'Hanoi aber au!'], ['a4', 'Des war jetzt nix!'], ['a5', 'So a Glomp!'], ['a6', 'Mensch Meier!']]},
  {g: '📣 Anfeuern beim Start', m: 'anfeuern', l: [['f1', 'Hopp, Schmalzkopf!'], ['f2', 'Auf geht’s!'], ['f3', 'Bloß ned hudla!'], ['f4', 'Obacht, jetzt goht’s los!'], ['f5', 'Gib Gas, du Seggl!'], ['f6', 'Des packsch!']]},
  {g: '🏆 Neuer Rekord', m: 'rekord', l: [['r1', 'Neuer Rekord, i glaub’s ned!'], ['r2', 'Des hot no koiner gschafft!'], ['r3', 'So guat warsch no nie!'], ['r4', 'Do legsch di nieder, a Rekord!']]},
  {g: '🪜 Hossinger Leiter: Schmalzkopf befreit', s: 'main', m: 'befreit', l: [['m1', 'Raus aus dem Fass!'], ['m2', 'Wieder oiner frei!']]},
  {g: '🤾 7m-Schießen: Tor', s: '7m', m: 'tor', l: [['t1', 'Toooor!'], ['t2', 'Drin isch er!']]},
  {g: '🎳 Kegeln: alle Neune', s: 'kegeln', m: 'neune', l: [['k1', 'Alle Neune!'], ['k2', 'Des isch a Kegler!']]},
  {g: '🏐 Völkerball: abgworfa', s: 'voelkerball', m: 'treffer', l: [['v1', 'Der isch drauß!'], ['v2', 'Volltreffer!']]},
  {g: '🛢️ Fassrollen: Erster am Adler', s: 'fass', m: 'erster', l: [['e1', 'Erschter am Adler!']]},
  {g: '🎄 Christbaumloben: Schnaps', s: 'loben', m: 'schnaps', l: [['p1', 'Prost!'], ['p2', 'Oiner goht no!']]}
];
// Die Geschichte (STORY in index.html): tobiN = data-t="N". 1 bis 9 liegen als bild/tobi/tobiN.mp3 vor, 10 bis 12 fehlen noch (Sprecher-Link).
var STORY_SAETZE = [
  ['tobi1', 'Es war einmal in Hossingen, hoch oben auf der Schwäbischen Alb.'], ['tobi2', 'In finsteren Zeiten herrschte dort ein strenger Ortsvorsteher.'],
  ['tobi3', 'Wer zu laut sang, die Kehrwoch vergaß oder am Sonntag schaffte, den ließ er in ein Fass stecken und durchs Brunnental hinunter nach Lautlingen rollen.'],
  ['tobi4', 'Doch keiner der Schmalzköpf hatte wirklich Unrecht getan.'],
  ['tobi5', 'Da beschloss Marcilus aus Lautlingen, hinauf nach Hossingen zu steigen, über die Hossinger Leiter, rechts der Gräbelesberg, links das Muisloch, und oben vorbei an der Schutzhütte, über die Wiese und durchs Brial.'],
  ['tobi6', 'Oben im Gasthaus Adler wartet ein Gläsle gelber Schnaps auf ihn: der Hossinger.'],
  ['tobi7', 'Im Tal lauern die schwarzen Kämpfer des Ortsvorstehers, und in der Dunkelheit geht der Burtales-Bua um, der Burggeist von der Burg Hossingen, ein Ritter, der seinen Kopf unter dem linken Arm trägt.'],
  ['tobi10', 'Helfen können nur der Schuhmacher, der auf dem Schuhmacherfelsen sitzt und Nägel in einen Schuh schlägt, und ein Krug Träublesmost am Muisloch.'],
  ['tobi11', 'Aus dem Muisloch flattern Fledermäuse, und drinnen versteckt sich ein Schmuggler mit seinen Kornsäcken.'],
  ['tobi12', 'Seine Frau schwört, er sei nicht da.'],
  ['tobi9', 'Oben auf der Wiese galoppiert nachts der Schimmelreiter zu seiner Liebsten, dem Burgfräulein.']
];
var STORY_LUECKEN = ['tobi10', 'tobi11', 'tobi12'];
