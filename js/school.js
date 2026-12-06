// Sewing school: short practice lessons for a beginner on the Brother LX27NT.
// Always check the printed manual that came with the machine: it is the final word.
const B = (en, es) => ({ en, es });

export const LESSONS = [
  {
    id: 'parts', icon: '◎', mins: 10,
    t: B('Meet your machine', 'Conoce tu máquina'),
    why: B('Know what each dial and lever does before the first stitch.', 'Saber qué hace cada perilla y palanca antes de la primera puntada.'),
    steps: [
      B('Handwheel (right side): always turn it TOWARDS you. Turning it lifts and lowers the needle by hand.', 'Volante (lado derecho): gíralo siempre HACIA ti. Sube y baja la aguja a mano.'),
      B('Stitch selection dial: picks one of the 27 stitches. Only turn it with the needle UP, out of the fabric.', 'Selector de puntadas: elige una de las 27 puntadas. Gíralo solo con la aguja ARRIBA, fuera de la tela.'),
      B('Reverse lever: hold it down to sew backwards. Used to lock the start and end of every seam.', 'Palanca de retroceso: mantenla abajo para coser hacia atrás. Sirve para asegurar el inicio y el final de cada costura.'),
      B('Presser foot lever (at the back): DOWN to sew, UP to move the fabric. Never sew with the foot up.', 'Palanca del prensatelas (atrás): ABAJO para coser, ARRIBA para mover la tela. Nunca cosas con el prensatelas arriba.'),
      B('Upper tension dial: leave it on the standard setting marked on the machine unless a test tells you otherwise (lesson 6).', 'Perilla de tensión superior: déjala en el valor estándar marcado en la máquina, salvo que una prueba diga otra cosa (lección 6).'),
      B('Needle plate lines: the numbers next to the needle are seam guides. Keep the fabric edge on the 1.5 line (5/8") for this app\'s patterns.', 'Líneas de la placa de aguja: los números junto a la aguja son guías de costura. Mantén el borde de la tela en la línea 1.5 (5/8") para los moldes de esta app.')
    ],
    tip: B('Find the same parts in the printed manual: it has the numbered picture of your exact model.', 'Busca las mismas partes en el manual impreso: tiene el dibujo numerado de tu modelo exacto.')
  },
  {
    id: 'bobbin', icon: '◉', mins: 10,
    t: B('Wind a bobbin', 'Llena una bobina'),
    why: B('The bottom thread. A badly wound bobbin is the number one cause of tangles.', 'Es el hilo de abajo. Una bobina mal llenada es la causa número uno de enredos.'),
    steps: [
      B('Use only Brother class 15 bobbins (the clear plastic ones that came with the machine). Other bobbins look similar but cause jams.', 'Usa solo bobinas Brother clase 15 (las de plástico transparente que vinieron con la máquina). Otras se parecen pero causan atascos.'),
      B('Put the thread spool on the spool pin and follow the bobbin-winding guide printed on top of the machine.', 'Pon el carrete en el portacarretes y sigue la guía de devanado impresa arriba de la máquina.'),
      B('Wrap the thread end clockwise around the empty bobbin 5 or 6 times, put the bobbin on the winder shaft and push it to the right.', 'Enrolla el hilo en la bobina vacía 5 o 6 vueltas en sentido horario, ponla en el eje devanador y empújala a la derecha.'),
      B('Hold the loose end, press the pedal gently, then snip the loose end after a few turns. Keep going at medium speed.', 'Sujeta la punta suelta, pisa el pedal suave, y corta la punta después de unas vueltas. Sigue a velocidad media.'),
      B('Stop when the bobbin is full (or slows by itself). Cut the thread, push the shaft back to the left.', 'Para cuando la bobina esté llena (o se frene sola). Corta el hilo y regresa el eje a la izquierda.')
    ],
    tip: B('The thread should look smooth and even, like a new spool. If it is loose and spongy, unwind it and start again.', 'El hilo debe verse parejo, como un carrete nuevo. Si queda flojo o esponjoso, sácalo y empieza de nuevo.')
  },
  {
    id: 'thread', icon: '∿', mins: 15,
    t: B('Thread the machine', 'Enhebra la máquina'),
    why: B('Correct threading fixes most problems before they start.', 'Un enhebrado correcto evita la mayoría de los problemas.'),
    steps: [
      B('Raise the presser foot FIRST (this opens the tension discs) and turn the handwheel until the needle is at its highest point.', 'Sube PRIMERO el prensatelas (abre los discos de tensión) y gira el volante hasta que la aguja quede en su punto más alto.'),
      B('Follow the numbered path printed on the machine: guide, down the right channel, round the U-turn, up to the take-up lever (you must see the thread go through its eye), down again.', 'Sigue el recorrido numerado impreso en la máquina: guía, baja por el canal derecho, vuelta en U, sube a la palanca tira-hilos (debes ver el hilo pasar por su ojo) y baja otra vez.'),
      B('Use the built-in needle threader to pass the thread through the needle from front to back.', 'Usa el enhebrador de aguja incorporado para pasar el hilo por la aguja de adelante hacia atrás.'),
      B('Open the bobbin cover plate, drop the bobbin in so the thread unwinds COUNTER-clockwise, and follow the slot as shown on the plate. Close the cover.', 'Abre la tapa de la bobina, colócala de modo que el hilo salga en sentido ANTIhorario y sigue la ranura como muestra la tapa. Cierra.'),
      B('Hold the top thread, turn the handwheel one full turn towards you, and pull: a loop of bobbin thread comes up. Pull both threads to the back, 10 cm long.', 'Sujeta el hilo de arriba, da una vuelta completa al volante hacia ti y tira: sube un lazo del hilo de la bobina. Lleva ambos hilos hacia atrás, 10 cm de largo.')
    ],
    tip: B('Tangle under the fabric ("bird\'s nest")? 9 times out of 10 the TOP thread missed the take-up lever or was threaded with the foot down. Rethread the top.', '¿Enredo bajo la tela ("nido")? 9 de cada 10 veces el hilo de ARRIBA no pasó por la palanca tira-hilos o se enhebró con el prensatelas abajo. Vuelve a enhebrar arriba.')
  },
  {
    id: 'paper', icon: '▤', mins: 20, sheets: true,
    t: B('Paper practice (no thread)', 'Práctica en papel (sin hilo)'),
    why: B('Learn to control speed and steer without wasting fabric.', 'Aprende a controlar la velocidad y guiar sin gastar tela.'),
    steps: [
      B('Print the practice sheets below. Unthread the machine (or leave it threaded, both work) and set a straight stitch, length 2.5.', 'Imprime las hojas de práctica de abajo. Desenhebra la máquina (o déjala enhebrada, ambas sirven) y pon puntada recta, largo 2.5.'),
      B('Sheet 1, straight lines: keep your eyes on the edge guide, not on the needle. Hands guide, they never pull.', 'Hoja 1, líneas rectas: mira la guía, no la aguja. Las manos guían, nunca jalan.'),
      B('Sheet 2, curves: go slowly and turn the paper a little at a time.', 'Hoja 2, curvas: ve despacio y gira el papel poco a poco.'),
      B('Sheet 3, corners: stop with the needle DOWN at the corner dot, lift the foot, turn the paper, lower the foot, continue. This is called pivoting.', 'Hoja 3, esquinas: para con la aguja ABAJO en el punto de la esquina, sube el prensatelas, gira el papel, baja el prensatelas y sigue. Esto se llama pivotar.'),
      B('Sheet 4, spiral: the final test of slow, steady control.', 'Hoja 4, espiral: la prueba final de control lento y constante.')
    ],
    tip: B('Change the needle after paper practice: paper dulls it.', 'Cambia la aguja después de practicar en papel: el papel la desafila.')
  },
  {
    id: 'seam', icon: '═', mins: 20,
    t: B('Your first seam', 'Tu primera costura'),
    why: B('Every garment is made of this: two layers, 1.5 cm from the edge, locked at both ends.', 'Toda prenda está hecha de esto: dos capas, a 1.5 cm del borde, aseguradas en ambos extremos.'),
    steps: [
      B('Cut two rectangles of cotton scrap, 30 × 15 cm. Pin them right sides together, pins at right angles to the edge.', 'Corta dos rectángulos de retazo de algodón, 30 × 15 cm. Prende con alfileres derecho con derecho, alfileres en ángulo recto al borde.'),
      B('Straight stitch, length 2.5. Line the edge up with the 1.5 mark on the needle plate.', 'Puntada recta, largo 2.5. Alinea el borde con la marca 1.5 de la placa.'),
      B('Sew 3 stitches forward, hold the reverse lever for 3 stitches back, then sew forward to the end. Repeat the back-and-forth at the end.', 'Cose 3 puntadas hacia adelante, retrocede 3 con la palanca, y sigue hasta el final. Repite el retroceso al final.'),
      B('Pull pins out just before the needle reaches them. Never sew over pins.', 'Quita los alfileres justo antes de que llegue la aguja. Nunca cosas sobre ellos.'),
      B('Press the seam flat as sewn, then open. Measure: is it 1.5 cm all along?', 'Plancha la costura tal como quedó, luego ábrela. Mide: ¿tiene 1.5 cm en todo el largo?')
    ],
    tip: B('Wobbly seam? Slow down and look at the 1.5 line, not the needle. A strip of masking tape on the plate at 1.5 cm helps.', '¿Costura torcida? Ve más despacio y mira la línea 1.5, no la aguja. Una tira de cinta de enmascarar en la placa a 1.5 cm ayuda.')
  },
  {
    id: 'tension', icon: '⇅', mins: 15,
    t: B('Tension test', 'Prueba de tensión'),
    why: B('Balanced tension = strong seams that do not pucker.', 'Tensión equilibrada = costuras fuertes que no se fruncen.'),
    steps: [
      B('Use a different colour in the bobbin than on top (for example pink on top, white below). Sew a line on two layers of scrap.', 'Usa un color distinto en la bobina y arriba (por ejemplo rosado arriba, blanco abajo). Cose una línea en dos capas de retazo.'),
      B('Look at the top: you should see only pink. Look underneath: only white. That is balanced.', 'Mira arriba: solo debes ver rosado. Abajo: solo blanco. Eso es equilibrio.'),
      B('White dots showing on top? Top tension is too tight: turn the dial to a lower number, one step at a time.', '¿Puntos blancos arriba? La tensión de arriba está muy apretada: baja el número de la perilla, de a un paso.'),
      B('Pink loops underneath? Top tension is too loose (or the machine is mis-threaded): rethread first, then turn the dial to a higher number.', '¿Lazos rosados abajo? La tensión de arriba está floja (o está mal enhebrada): vuelve a enhebrar primero, luego sube el número.'),
      B('Write the number that works for each fabric in the fabric\'s notes in the app.', 'Anota el número que funciona para cada tela en las notas de la tela en la app.')
    ]
  },
  {
    id: 'zigzag', icon: '⋀', mins: 15,
    t: B('Finish edges with zigzag', 'Termina bordes con zigzag'),
    why: B('Your machine is not an overlocker: zigzag stops woven edges from fraying.', 'Tu máquina no es overlock: el zigzag evita que los bordes de tela plana se deshilachen.'),
    steps: [
      B('Choose zigzag, width about 5 (the widest on the LX27NT), length about 2.', 'Elige zigzag, ancho cerca de 5 (el máximo de la LX27NT), largo cerca de 2.'),
      B('Sew along the raw edge so the right swing of the needle lands just OFF the fabric.', 'Cose por el borde crudo de modo que el lado derecho del zigzag caiga justo FUERA de la tela.'),
      B('Edge curling into a tunnel? Shorten the width a little, or sew 5 mm in from the edge and trim close afterwards.', '¿El borde se enrolla como túnel? Reduce un poco el ancho, o cose a 5 mm del borde y recorta después.'),
      B('Try it on your first-seam sample: finish each seam allowance separately, then press open.', 'Pruébalo en tu muestra de primera costura: termina cada margen por separado y plancha abierto.')
    ],
    tip: B('Very fine or sheer fabrics: use a French seam instead (the Workshop explains it when a design needs it).', 'Telas muy finas o transparentes: usa costura francesa (el Taller la explica cuando el diseño la necesita).')
  },
  {
    id: 'hem', icon: '⌒', mins: 20,
    t: B('Hems: straight and curved', 'Bastas: rectas y curvas'),
    why: B('Every skirt and dress ends in a hem. Practise both kinds.', 'Toda falda y vestido termina en una basta. Practica los dos tipos.'),
    steps: [
      B('Straight hem: press up 1 cm, then 2 cm. Pin and stitch close to the inner fold, sewing from the wrong side.', 'Basta recta: dobla y plancha 1 cm, luego 2 cm. Prende y cose cerca del doblez interior, desde el revés.'),
      B('Curved (narrow) hem for circle skirts: stitch 1 cm from the edge, press up along that line, trim to 5 mm, press up again and stitch close to the fold.', 'Basta curva (angosta) para faldas de círculo: cose a 1 cm del borde, dobla por esa línea, recorta a 5 mm, dobla otra vez y cose cerca del doblez.'),
      B('Use the free arm (slide off the accessory box) for small tubes like sleeve hems.', 'Usa el brazo libre (saca la caja de accesorios) para tubos pequeños como bastas de manga.')
    ],
    tip: B('Press every fold with the iron before sewing. Pressing is half of sewing.', 'Plancha cada doblez antes de coser. Planchar es la mitad de coser.')
  },
  {
    id: 'zip', icon: '⧘', mins: 25,
    t: B('Put in a zip', 'Pon una cremallera'),
    why: B('Most fitted skirts and dresses close with a zip.', 'La mayoría de faldas y vestidos ajustados cierran con cremallera.'),
    steps: [
      B('On a scrap seam, sew the seam below the zip opening with normal stitches, then baste (longest stitch, 4) the opening closed. Press open.', 'En una costura de práctica, cose la parte bajo la abertura con puntada normal y luego hilvana la abertura (puntada más larga, 4). Plancha abierto.'),
      B('Place the zip face down on the pressed seam, centred on it. Pin or tape it.', 'Pon la cremallera boca abajo sobre la costura planchada, centrada. Préndela o pégala con cinta.'),
      B('Change to the zipper foot. Sew down one side, across the bottom, and up the other side, from the right side of the fabric.', 'Cambia al prensatelas de cremallera. Cose bajando por un lado, cruza abajo y sube por el otro, desde el derecho de la tela.'),
      B('When the slider gets in the way: needle down, lift the foot, slide the zip past, lower the foot, continue.', 'Cuando el cursor estorbe: aguja abajo, sube el prensatelas, pasa el cursor, baja el prensatelas y sigue.'),
      B('Unpick the basting stitches with the seam ripper. Done!', 'Quita el hilván con el descosedor. ¡Listo!')
    ]
  },
  {
    id: 'buttonhole', icon: '▭', mins: 20,
    t: B('1-step buttonhole', 'Ojal en 1 paso'),
    why: B('Your machine does it automatically, sized to your button.', 'Tu máquina lo hace sola, del tamaño de tu botón.'),
    steps: [
      B('Practise on two layers of scrap with interfacing ironed between them, like a real button band.', 'Practica en dos capas de retazo con entretela planchada entre ellas, como una tapeta real.'),
      B('Put the button in the holder at the back of the buttonhole foot and attach the foot.', 'Pon el botón en el soporte de atrás del prensatelas de ojales y coloca el prensatelas.'),
      B('Select the buttonhole stitch, pull the buttonhole lever all the way down so it sits behind the bracket on the foot.', 'Selecciona la puntada de ojal y baja la palanca de ojales del todo para que quede detrás del tope del prensatelas.'),
      B('Hold the top thread lightly and sew: the machine stitches both sides and the ends, then stops sewing forward. Lock with a few stitches if the manual says so.', 'Sujeta suave el hilo de arriba y cose: la máquina hace ambos lados y los extremos, y deja de avanzar. Remata con unas puntadas si el manual lo indica.'),
      B('Put a pin across the end, then cut the middle open with the seam ripper, cutting towards the pin.', 'Pon un alfiler atravesado en el extremo y abre el centro con el descosedor, cortando hacia el alfiler.')
    ],
    tip: B('Always sew one test buttonhole on a scrap of the real fabric before the garment.', 'Haz siempre un ojal de prueba en un retazo de la tela real antes de la prenda.')
  }
];

// Printable A4 paper-practice sheets (1 unit = 1 mm)
export function practiceSheets(labels = {}) {
  const tr = s => labels[s] || s;
  const W = 190, H = 277;
  const head = (n, title) => `<text x="0" y="8" font-family="Georgia" font-size="7">${n}. ${tr(title)}</text><text x="${W}" y="8" font-size="3.5" text-anchor="end" fill="#888">Deyci Atelier</text>`;
  const svg = (hd, inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="190mm" height="277mm" viewBox="0 0 ${W} ${H}">${hd}<g fill="none" stroke="#B05A6A" stroke-width="0.6">${inner}</g></svg>`;
  const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#B8975A" stroke="none"/>`;
  const pages = [];
  // 1 straight lines
  let s = ''; for (let y = 25; y < H - 5; y += 14) s += `<line x1="10" y1="${y}" x2="${W - 10}" y2="${y}"/>${dot(10, y)}`;
  pages.push(svg(head(1, 'Straight lines'), s));
  // 2 curves
  s = ''; for (let y = 30; y < H - 15; y += 22) { let d = `M10 ${y}`; for (let x = 10; x + 30 <= W - 10; x += 30) d += ` q15 ${(x / 30) % 2 ? -12 : 12} 30 0`; s += `<path d="${d}"/>${dot(10, y)}`; }
  pages.push(svg(head(2, 'Curves'), s));
  // 3 corners
  s = ''; for (let y = 30; y < H - 20; y += 30) { let d = `M10 ${y + 15}`, pts = ''; for (let x = 10, up = true; x < W - 20; x += 20, up = !up) { const nx = x + 20, ny = up ? y : y + 15; d += ` L${nx} ${ny}`; pts += dot(nx, ny); } s += `<path d="${d}"/>${pts}${dot(10, y + 15)}`; }
  pages.push(svg(head(3, 'Corners: stop on each dot, needle down, pivot'), s));
  // 4 spiral
  s = ''; let d = ''; const cx = W / 2, cy = H / 2 + 5; for (let a = 0; a < Math.PI * 2 * 6; a += 0.05) { const r = 85 - a * 2.1; if (r < 6) break; d += (d ? ' L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); }
  s = `<path d="${d}"/>${dot(cx + 85, cy)}`;
  pages.push(svg(head(4, 'Spiral'), s));
  return pages;
}
