export const pickOne = <T>(a: T[]): T => a[(Math.random() * a.length) | 0];
const first = ['Jochen', 'Sabine', 'Kevin', 'Renate', 'Torben', 'Uschi', 'Detlef', 'Chantal', 'Horst', 'Gudrun', 'Malte', 'Ingrid', 'Rüdiger', 'Heike', 'Olaf', 'Birgit', 'Finn-Luca', 'Hannelore', 'Günther', 'Jacqueline', 'Bernd', 'Waltraud', 'Sören', 'Petra', 'Dieter', 'Mandy', 'Klaus-Dieter', 'Elke', 'Norbert', 'Svenja', 'Eberhard', 'Marlies', 'Ayşe', 'Mehmet', 'Agnieszka', 'Goran'];
export const newName = () => `${pickOne(first)} ${pickOne('ABDEFGHKLMNPRSTWZ'.split(''))}.`;

export const barks: Record<string, string[]> = {
  kill: ['Für die Gemütlichkeit!', 'Zurück an Absender!', 'Widerspruch abgelehnt!', 'Das gibt einen Aktenvermerk!', 'Nächster, bitte!', 'Frist abgelaufen!', 'Ordnung muss sein!', 'Bitte Platz machen!', 'Hausordnung, Paragraf eins!'],
  reload: ['Lade nach!', 'Moment, Papierstau!', 'Magazin leer, Kaffee auch!', 'Kurz warten, Umbuchung!'],
  hurt: ['Aua, dienstlich!', 'Das melde ich!', 'Ist das noch Arbeitszeit?', 'Mein guter Kittel!', 'Berufsunfall!', 'Das war mein Lieblingsbein!'],
  ff: ['He! Eigene Leute!', 'Falsche Richtung, Kollege!', 'Das gibt ein Personalgespräch!', 'Ich stehe auf deiner Seite!'],
  sorry: ['Entschuldigung!', 'Du standest im Weg!', 'War das deins?', 'Kommt nicht wieder vor!'],
  strike: ['Antrag ist raus!', 'Deckung, wird genehmigt!', 'Von oben kommt Hilfe!', 'Kopf einziehen!'],
  spawn: ['Erster Arbeitstag!', 'Wo ist die Kantine?', 'Ich bin nur Vertretung!', 'Mir wurde Homeoffice versprochen!', 'Bin ich hier richtig?'],
  idle: ['Riecht nach Rasen hier.', 'Meine Mutter ist stolz. Sagt sie.', 'Wie groß war ich nochmal vorher?', 'Hat jemand Pfand?', 'Ich hab noch elf Tage Resturlaub.', 'Früher passte ich in ein Auto.', 'Sind wir sicher, dass die Käfer riesig sind?', 'Mein Vertrag endet heute. So oder so.', 'Mein Vorgänger hieß auch schon so. Steht noch im Helm.', 'Sind wir eigentlich die Guten? Frage für einen Kollegen.'],
  nade: ['Granate, mit Anlage!', 'Obacht!', 'Eine Kleinigkeit für euch!'],
  loot: ['Pfand!', 'Das nehm ich mit!', 'Beweismittel. Meins.'],
  boss: ['Das ist aber ein großer.', 'Ich möchte bitte kündigen!', 'Wer hat den reingelassen?'],
  bus: ['Der Bus! Er ist fast pünktlich!', 'Einsteigen, bitte!', 'Ich hab kein Kleingeld!'],
  gnome: ['Nicht wegschauen!', 'Der stand eben noch woanders!', 'Der Zwerg hat geblinzelt!'],
  drink: ['Prost!', 'Rein medizinisch!', 'Auf ex!'],
  call: ['Ich hab da mal was beantragt!', 'Keine Sorge, ich hab den Kurs besucht!', 'Ich übernehme das, Kollege!', 'Mein erster Antrag! Mama wäre stolz!'],
  oops: ['War das links oder das andere Links?', 'Ups. Kann man das stornieren?', 'Oh. Bitte alle mal weggehen!'],
  missed: ['Hallo? Ich hab doch gewinkt!', 'Dann laufe ich eben. Drei Jahre.', 'Der hat mich genau gesehen!'],
  // more of the same, at the end because the voice files are numbered
  kill2: ['Abgelehnt, ohne Begründung!', 'Wird nachgereicht. In Teilen!', 'Schalter geschlossen!', 'Bitte nicht persönlich nehmen!', 'Ersatzlos gestrichen!', 'Ihre Nummer wurde aufgerufen!', 'Vorgang abgeschlossen!', 'Das war die mündliche Verwarnung!', 'Kein Anspruch auf Rückgabe!', 'Guten Tag, Räumung!'],
  loot2: ['Finderlohn!', 'Das merkt doch keiner!'],
  spawn2: ['Stand so nicht in der Anzeige!', 'Wem gehört das Bein hier?', 'Ist der Platz noch warm?'],
  idle2: ['Mein Helm riecht nach Limo.', 'Zu Hause wartet niemand. Aber das Essen ist noch warm.', 'Hat hier jemand Empfang?', 'Ich wollte eigentlich in die Buchhaltung.'],
};
const said: string[] = [];
/** a line of this kind that nobody has said lately */
export const barkOf = (k: string) => { const a = [...(barks[k] ?? [k]), ...(barks[k + '2'] ?? [])], b = a.filter(t => !said.includes(t)), t = pickOne(b.length ? b : a); said.push(t); if (said.length > 24) said.shift(); return t; };
export const obits = ['wurde fristgerecht entlassen.', 'ist jetzt Teil des Bodens.', 'hat die Probezeit nicht bestanden.', 'ist unbekannt verzogen.', 'war sehr beliebt. Glauben wir.', 'hinterlässt einen Bausparvertrag.', 'geht in den verdienten Ruhestand.', 'wird mit sofortiger Wirkung ersetzt.', 'hat noch 0 Urlaubstage.', 'wird den Angehörigen als Umzug mitgeteilt.', 'war versichert. Das Gewehr zumindest.', 'bekommt eine sehr kleine Trauerfeier.', 'wurde in den Bestand „Sonstiges“ überführt.', 'wird in zwei Umschlägen zurückgeschickt.', 'hatte noch Kuchen im Kühlschrank. Hatte.'];
export const deathBy: Record<string, string> = { ant: 'Todesursache: Ameise, handelsüblich.', strike: 'Todesursache: eigener Antrag, bewilligt.', nade: 'Todesursache: eigene Granate.', kollege: 'Todesursache: Kollege.', alarmclock: 'Todesursache: aufgestanden.', gnome: 'Todesursache: weggeschaut.', mouse: 'Todesursache: Doppelklick.', toaster: 'Todesursache: Frühstück.', wasp: 'Todesursache: Pflaumenkuchen in der Nähe.', stiefel: 'Todesursache: Schuhgröße 46.', hazard: 'Todesursache: Bodenbeschaffenheit.', fireant: 'Todesursache: Ameise, scharf.', stinkbug: 'Todesursache: Raumklima.', spider: 'Todesursache: wollte sie mit dem Glas raustragen.', stagbeetle: 'Todesursache: stand unter Naturschutz. Der Käfer.', drone: 'Todesursache: Geschenk für Kinder ab 8.', razor: 'Todesursache: Nassrasur, trocken.', lantern: 'Todesursache: Erleuchtung.', dungbeetle: 'Todesursache: Mist.', flamingo: 'Todesursache: Gartendekoration.', bricks: 'Todesursache: barfuß.', vacuum: 'Todesursache: Hausputz.', mole: 'Todesursache: Tiefbau.', stapler: 'Todesursache: abgeheftet.', angler: 'Todesursache: Petri Heil.', barrow: 'Todesursache: Verkehrsunfall mit Schubkarre.', gnomeking: 'Todesursache: Monarchie.', lupe: 'Todesursache: Physikunterricht.', bus: 'Todesursache: ÖPNV.', maeher: 'Todesursache: Rasenpflege.', kugel: 'Todesursache: alle neune.', baum: 'Todesursache: Besinnlichkeit.', pfote: 'Todesursache: Katzenklo.', hand: 'Todesursache: Mitternachtssnack.', wender: 'Todesursache: gut durch.', rakete: 'Todesursache: Silvester, privat.', turret: 'Todesursache: Gerät ohne Prüfplakette.' };

export const tips = [
  'Die Käfer sind nicht riesig. Diese Information ist geheim. Bitte vergessen Sie sie.',
  'Pocketdiver werden auf sieben Zentimeter geschrumpft. Das spart 94 Prozent Treibstoff und 100 Prozent Rückfragen.',
  'Beschuss durch Kollegen gilt als Arbeitsunfall und ist unter Formular 7b zu melden.',
  'Gezielt wird automatisch. Verantwortung wird manuell übernommen.',
  'Halten Sie den Feuerknopf, zielt Ihr Soldat selbst. Ziehen Sie, zielen Sie. Haftbar sind in beiden Fällen Sie.',
  'Gartenzwerge bewegen sich nur, wenn niemand hinsieht. Genau wie das Bauamt.',
  'Gepanzerte Gegner haben hinten eine Schwachstelle. Wie die meisten Behörden.',
  'Nester schließt man mit Granaten. Ein freundliches Schreiben blieb ohne Wirkung.',
  'Wer in den Bus steigt, behält seine Waffe. Wer liegen bleibt, vererbt sie.',
  'Der Bus wartet zwanzig Sekunden. Danach gilt der Auftrag als erfüllt und Sie als zu Fuß.',
  'Ein Kurzer heilt sofort. Fragen Sie nicht Ihren Arzt, er ist auch Pocketdiver.',
  'Der Hechtsprung schützt vor fast allem, außer vor der Landung.',
  'Verwundete Kollegen bitte nicht ansprechen. Das weckt Erwartungen.',
  'Ihr Umhang ist ein Geschirrtuch. Bitte tragen Sie ihn mit Stolz und bei 60 Grad.',
  'Freiheit ist, wenn man trotzdem um 22 Uhr leise ist.',
  'Die Vereinigten Vororte befinden sich nicht im Krieg. Es ist eine bewaffnete Nachbarschaftshilfe.',
  'Sollten Sie sterben, bleiben Sie bitte liegen. Der Nachrücker findet Sie.',
  'Stehen Sie nie unter einem Stiefel, den Sie selbst beantragt haben.',
  'Gemütlichkeit ist nicht verhandelbar.',
  'Ihre Tapferkeitsurkunde liegt bereit. Der Drucker ist gefallen.',
  'Zivile Opfer gibt es nicht. Wer getroffen wurde, war dienstlich dort.',
  'Ihre Meinung ist uns wichtig. Sie liegt Ihrer Akte bei.',
  'Kapitulieren können Sie in Zimmer 204, dienstags von 9 bis 9 Uhr.',
  'Weichen Sie im letzten Moment aus, füllt sich Ihr Magazin von selbst. Die Rechtsabteilung prüft, wie.',
  'Gepanzerte Gegner, die gegen Hindernisse rennen, sind kurz ungeschützt. Stellen Sie sich also vor etwas Hartes.',
  'Kollegen dürfen ebenfalls Anträge stellen. Wohin, steht im Kleingedruckten.',
  'In Kisten finden sich Waffen, Anträge und manchmal ein Ticken.',
  'Zweimal dieselbe Waffe ergibt eine bessere. Das Prinzip stammt aus der Verwaltung.',
  'Kronkorken sind Fortbildungspunkte. Bitte nicht mit den Zähnen öffnen.',
  'Ein goldener Zwerg flieht mit Steuergeldern. Bitte sichern Sie das Geld. Den Zwerg nicht.',
];
export const news = [
  'EILMELDUNG: Regierung dementiert, dass die Käfer schon vorher da waren.',
  'Umfrage: 104 Prozent der Bürger zufrieden. Die restlichen werden noch befragt.',
  'Wetter: heiter bis Orbitalbeschuss.',
  'Neue Studie: Soldaten im Taschenformat essen weniger und beschweren sich leiser.',
  'Kinderhilfswerk kritisiert Körpergröße der Soldaten. Ministerium: Die sind erwachsen.',
  'Rentenalter für Pocketdiver bleibt bei 23. Erreicht hat es noch niemand.',
  'Toaster verweigert Aussage. Beobachter sprechen von verhärteten Krusten.',
  'Kehrwoche galaxisweit eingeführt. Drei Planeten legen Widerspruch ein, zwei davon gibt es noch.',
  'Verkehrsfunk: Linie 13 verspätet sich wegen Personen, Käfern und Wracks im Gleisbett.',
  'Ministerium stellt klar: Der Stiefel war eine Friedensmission.',
  'Pfandbetrug: Soldat gibt Helm am Automaten ab, erhält 8 Cent und Strafverfahren.',
  'Lokales: Nachbar mäht am Sonntag. Lupe im Anflug.',
  'Kultur: „Denen zeigen wir’s“ bleibt auf Platz eins der Charts. Platz zwei wurde verboten.',
  'Heldenfriedhof zieht um in Schuhkarton. Mehr Platz für alle.',
  'Verteidigungshaushalt verdoppelt. Soldaten zum Ausgleich halbiert.',
  'Friedensverhandlungen gescheitert: Gegenseite war verhandlungsbereit.',
  'Ministerium: Bei uns gibt es keine Propaganda. Es gibt nur sehr gute Nachrichten.',
  'Denkmal für den unbekannten Soldaten enthüllt. Name war bekannt, Tafel zu klein.',
];
export const winLines = ['Planet etwas gemütlicher. Weiter so.', 'Die Vororte sind stolz. Es gibt Kuchen. Nicht für Sie.', 'Hervorragende Arbeit. Ihr Überleben wurde zur Kenntnis genommen.', 'Einsatz erfolgreich. Bitte Schuhe abputzen.', 'Vorbildlich. Ihr Name wird im Rundbrief falsch geschrieben.', 'Sieg! Der Planet gehört jetzt uns. Wir haben noch keine Idee, wofür.', 'Sie leben noch. Bitte klären Sie das mit der Personalabteilung.'];
export const loseLines = ['Der Einsatz war ein Erfolg, sobald wir die Definition geändert haben.', 'Alle tot. Aber pünktlich.', 'Kein Problem, wir haben Sie in großer Stückzahl.', 'Wir sprechen von einem taktischen Ableben.', 'Ihre Angehörigen erhalten einen Gutschein.', 'Ihr Opfer war nicht umsonst. Es kostete 4,80 pro Person.'];
