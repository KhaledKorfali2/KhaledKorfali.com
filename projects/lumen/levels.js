/* Lumen levels. Each is { w, h, emitters, targets, walls, tray, solution }.

   emitters : { x, y, d, c }  a lamp at (x, y) shining in direction d (0 right, 1 down, 2 left, 3 up)
   targets  : { x, y, c }     must be lit by exactly colour c
   walls    : [x, y]
   tray     : how many of each piece the player gets
   solution : one known solution, used by the Hint button (cell index → piece)
   Colours are bits: red 1, green 2, blue 4, so yellow is 3, magenta 5, cyan 6, white 7.

   These were generated: a random solved board is built, then the solver in
   model.js counts every way to finish it. A puzzle is kept only if it has at
   most three solutions and none that leaves a piece unused. Run Lumen.check(n)
   in the browser console to count a level's solutions. */
window.LUMEN_LEVELS = [
  {"w":5,"h":5,"emitters":[{"x":4,"y":2,"d":2,"c":7}],"targets":[{"x":2,"y":0,"c":7}],"walls":[],"tray":{"mirror":1},"solution":{"12":{"t":"mirror","o":1}},"tip":"Drag the mirror from the tray onto the board. Tap it to turn it."},
  {"w":5,"h":5,"emitters":[{"x":1,"y":4,"d":3,"c":7}],"targets":[{"x":0,"y":2,"c":7}],"walls":[],"tray":{"mirror":1},"solution":{"11":{"t":"mirror","o":1}}},
  {"w":5,"h":5,"emitters":[{"x":4,"y":3,"d":2,"c":7}],"targets":[{"x":0,"y":2,"c":7},{"x":4,"y":1,"c":7}],"walls":[[1,0],[0,0],[4,2]],"tray":{"mirror":2},"solution":{"5":{"t":"mirror","o":0},"15":{"t":"mirror","o":1}},"tip":"Every piece in the tray is needed."},
  {"w":5,"h":5,"emitters":[{"x":2,"y":0,"d":1,"c":7}],"targets":[{"x":1,"y":2,"c":7},{"x":0,"y":0,"c":7}],"walls":[[3,3],[3,0]],"tray":{"mirror":2},"solution":{"10":{"t":"mirror","o":1},"12":{"t":"mirror","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":5,"y":3,"d":2,"c":7}],"targets":[{"x":2,"y":4,"c":7},{"x":0,"y":5,"c":7}],"walls":[[1,5],[3,0],[0,0]],"tray":{"mirror":3},"solution":{"21":{"t":"mirror","o":0},"24":{"t":"mirror","o":0},"27":{"t":"mirror","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":5,"y":1,"d":2,"c":7}],"targets":[{"x":1,"y":5,"c":7},{"x":2,"y":0,"c":7}],"walls":[[0,0],[0,3]],"tray":{"mirror":3},"solution":{"1":{"t":"mirror","o":0},"3":{"t":"mirror","o":1},"9":{"t":"mirror","o":1}}},
  {"w":6,"h":6,"emitters":[{"x":0,"y":2,"d":0,"c":7}],"targets":[{"x":5,"y":3,"c":2},{"x":3,"y":4,"c":4},{"x":4,"y":1,"c":1}],"walls":[[0,4],[1,5],[4,3]],"tray":{"prism":1,"mirror":2},"solution":{"9":{"t":"mirror","o":0},"15":{"t":"prism","o":0},"17":{"t":"mirror","o":1}},"tip":"New piece: the prism splits white light. Red turns left, green goes straight, blue turns right."},
  {"w":6,"h":6,"emitters":[{"x":2,"y":5,"d":3,"c":7}],"targets":[{"x":0,"y":3,"c":1},{"x":3,"y":1,"c":2},{"x":3,"y":5,"c":4}],"walls":[[4,5],[4,2],[4,0],[5,5],[1,5]],"tray":{"prism":1,"mirror":2},"solution":{"8":{"t":"mirror","o":0},"20":{"t":"prism","o":0},"21":{"t":"mirror","o":1}}},
  {"w":6,"h":6,"emitters":[{"x":5,"y":4,"d":2,"c":7}],"targets":[{"x":1,"y":3,"c":2},{"x":5,"y":5,"c":1},{"x":3,"y":0,"c":4}],"walls":[[4,2],[5,1]],"tray":{"prism":1,"mirror":2},"solution":{"25":{"t":"mirror","o":1},"27":{"t":"prism","o":0},"33":{"t":"mirror","o":1}}},
  {"w":6,"h":6,"emitters":[{"x":5,"y":1,"d":2,"c":7}],"targets":[{"x":2,"y":2,"c":7},{"x":5,"y":0,"c":7}],"walls":[[3,5],[1,4],[0,4],[2,0],[0,0]],"tray":{"mirror":2,"splitter":1},"solution":{"3":{"t":"mirror","o":0},"8":{"t":"mirror","o":0},"9":{"t":"splitter","o":1}},"tip":"New piece: the splitter lets light through and reflects a copy."},
  {"w":6,"h":6,"emitters":[{"x":0,"y":2,"d":0,"c":7}],"targets":[{"x":0,"y":5,"c":7},{"x":4,"y":1,"c":7}],"walls":[[4,5],[3,5],[2,0],[5,3]],"tray":{"mirror":2,"splitter":1},"solution":{"13":{"t":"splitter","o":1},"16":{"t":"mirror","o":0},"31":{"t":"mirror","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":0,"y":3,"d":0,"c":7}],"targets":[{"x":3,"y":4,"c":7},{"x":0,"y":2,"c":7}],"walls":[[1,5],[3,2],[0,4],[4,0]],"tray":{"mirror":2,"splitter":1},"solution":{"13":{"t":"mirror","o":1},"19":{"t":"splitter","o":0},"21":{"t":"mirror","o":1}}},
  {"w":7,"h":7,"emitters":[{"x":6,"y":4,"d":2,"c":7}],"targets":[{"x":3,"y":5,"c":2},{"x":5,"y":0,"c":4},{"x":2,"y":6,"c":1}],"walls":[[1,4],[5,5],[0,3]],"tray":{"prism":1,"mirror":3},"solution":{"4":{"t":"mirror","o":0},"31":{"t":"mirror","o":0},"32":{"t":"prism","o":0},"46":{"t":"mirror","o":0}}},
  {"w":7,"h":7,"emitters":[{"x":0,"y":5,"d":0,"c":7}],"targets":[{"x":2,"y":3,"c":1},{"x":6,"y":6,"c":2},{"x":1,"y":2,"c":4}],"walls":[[0,4],[4,6],[0,2],[4,4]],"tray":{"prism":1,"mirror":3},"solution":{"37":{"t":"prism","o":0},"41":{"t":"mirror","o":1},"43":{"t":"mirror","o":1},"44":{"t":"mirror","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":2,"y":5,"d":3,"c":7}],"targets":[{"x":2,"y":0,"c":4},{"x":3,"y":1,"c":4},{"x":2,"y":3,"c":7}],"walls":[[4,5],[0,3],[3,3],[1,1],[5,1]],"tray":{"prism":1,"mirror":2,"blue":1},"solution":{"4":{"t":"mirror","o":1},"8":{"t":"prism","o":0},"10":{"t":"mirror","o":0},"14":{"t":"blue","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":3,"y":0,"d":1,"c":7}],"targets":[{"x":5,"y":5,"c":4},{"x":3,"y":5,"c":4},{"x":3,"y":2,"c":7}],"walls":[[0,1],[2,1],[0,2],[5,3],[1,5]],"tray":{"prism":1,"mirror":2,"blue":1},"solution":{"20":{"t":"mirror","o":0},"21":{"t":"prism","o":0},"27":{"t":"blue","o":0},"32":{"t":"mirror","o":1}}},
  {"w":6,"h":6,"emitters":[{"x":5,"y":2,"d":2,"c":7}],"targets":[{"x":0,"y":2,"c":6},{"x":3,"y":5,"c":1},{"x":2,"y":1,"c":2}],"walls":[[2,4],[1,3],[2,3],[4,3],[5,4]],"tray":{"prism":1,"splitter":1,"mirror":2},"solution":{"0":{"t":"mirror","o":0},"3":{"t":"mirror","o":1},"14":{"t":"splitter","o":1},"15":{"t":"prism","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":3,"y":0,"d":1,"c":7}],"targets":[{"x":0,"y":4,"c":6},{"x":3,"y":5,"c":2},{"x":4,"y":4,"c":1}],"walls":[[5,1],[5,0],[1,1],[1,2],[2,2]],"tray":{"prism":1,"splitter":1,"mirror":2},"solution":{"18":{"t":"mirror","o":0},"21":{"t":"prism","o":0},"22":{"t":"mirror","o":1},"27":{"t":"splitter","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":4,"y":0,"d":1,"c":7}],"targets":[{"x":2,"y":1,"c":4},{"x":2,"y":5,"c":2},{"x":1,"y":3,"c":6}],"walls":[[0,5],[0,0],[2,4],[3,1],[3,4]],"tray":{"prism":1,"splitter":1,"mirror":2},"solution":{"20":{"t":"splitter","o":1},"22":{"t":"prism","o":0},"31":{"t":"mirror","o":1},"34":{"t":"mirror","o":0}}},
  {"w":6,"h":6,"emitters":[{"x":0,"y":2,"d":0,"c":7}],"targets":[{"x":2,"y":4,"c":5},{"x":0,"y":4,"c":4}],"walls":[[4,4],[3,0],[0,0]],"tray":{"splitter":1,"mirror":2,"red":1,"blue":1},"solution":{"14":{"t":"splitter","o":1},"15":{"t":"mirror","o":1},"20":{"t":"red","o":0},"21":{"t":"blue","o":0},"27":{"t":"mirror","o":0}},"tip":"New piece: a filter lets only its own colour through. Red and blue light together make magenta."}
];
