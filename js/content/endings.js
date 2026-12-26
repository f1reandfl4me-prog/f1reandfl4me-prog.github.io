// Stellungen zum Ausspielen gegen die Engine. par = Züge, die für einen sauberen Gewinn reichen.
export const ENDINGS = [
  { id: 'leiter', name: 'Treppenmatt mit zwei Türmen', fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1', par: 14, lvl: 1, tip: 'Ein Turm sperrt eine Reihe, der andere gibt auf der nächsten Schach. Wird ein Turm angegriffen, geht er auf derselben Reihe ans andere Ende.' },
  { id: 'dt', name: 'Treppenmatt mit Dame und Turm', fen: '8/8/4k3/8/8/8/8/R2QK3 w - - 0 1', par: 9, lvl: 1, tip: 'Dieselbe Treppe. Achte darauf, dass der König nach jedem Zug noch ein Feld hat oder im Schach steht.' },
  { id: 'dame', name: 'König und Dame gegen König', fen: '8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', par: 17, lvl: 2, tip: 'Dame einen Springerzug vom König entfernt stellen, dann seine Züge nachmachen. Steht er in der Ecke: Dame stehen lassen, König holen.' },
  { id: 'dame-s', name: 'Dasselbe mit Schwarz', fen: 'q3k3/8/8/8/3K4/8/8/8 b - - 0 1', par: 17, lvl: 2, tip: 'Gleiche Methode, andere Blickrichtung.' },
  { id: 'patt1', name: 'Dame gegen König am Rand', fen: '7k/8/8/6Q1/8/8/8/4K3 w - - 0 1', par: 9, lvl: 2, tip: 'Der König hat nur noch h7. Nimm ihm dieses Feld nicht weg, sonst ist es Stalemate. Hol zuerst deinen König.' },
  { id: 'turm', name: 'König und Turm gegen König', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', par: 24, lvl: 3, tip: 'Der Turm macht einen Käfig, der König hilft. Stehen sich die Könige direkt gegenüber, gibt der Turm Schach.' },
  { id: 'bauer', name: 'Der Bauer läuft durch', fen: '8/4k3/8/4K3/8/8/4P3/8 w - - 0 1', par: 24, lvl: 3, tip: 'Der König geht vor dem Bauern. Hier stehen sich die Könige gegenüber, und du hast noch einen Bauernzug in Reserve. Dann muss er zur Seite.' },
  { id: 'umw', name: 'Umwandeln und mattsetzen', fen: '8/P7/8/8/3k4/8/8/4K3 w - - 0 1', par: 14, lvl: 1, tip: 'Zur Dame umwandeln, danach die Damen-Technik. Eine zweite Dame brauchst du nicht.' },
  { id: 'mehrturm', name: 'Turm mehr, noch Bauern da', fen: '6k1/5ppp/8/8/8/8/1P3PPP/R5K1 w - - 0 1', par: 6, lvl: 1, tip: 'Schau zuerst auf die Grundreihe.' },
  { id: 'mehrfigur', name: 'Eine Figur mehr', fen: 'r4rk1/ppp2ppp/3p1n2/4p3/4P3/2NP1N2/PPP2PPP/R4RK1 w - - 0 1', par: 60, lvl: 3, tip: 'Tausche Figuren, nicht Bauern. Je leerer das Brett, desto mehr zählt deine Mehrfigur.' },
];
