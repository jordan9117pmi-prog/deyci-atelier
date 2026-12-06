// Step-by-step instructions for the Brother LX27NT, with warnings and workarounds.
import { allPieces, cutLayout, estimateHem } from './pattern.js';
import { difficulty } from './garments.js';

const B = (en, es) => ({ en, es });

export const MACHINE = {
  name: 'Brother LX27NT',
  can: [
    B('Straight stitch and zigzag (27 built-in stitches)', 'Puntada recta y zigzag (27 puntadas incorporadas)'),
    B('1-step buttonholes with the included buttonhole foot', 'Ojales en 1 paso con el prensatelas de ojales incluido'),
    B('Zips with the included zipper foot', 'Cremalleras con el prensatelas para cremallera incluido'),
    B('Free arm for sleeves, cuffs and small hems', 'Brazo libre para mangas, puños y bastas pequeñas')
  ],
  cannot: [
    B('No overlocker: finish edges with zigzag, pinking shears or French seams', 'No es overlock: termina los bordes con zigzag, tijeras de zigzag o costura francesa'),
    B('No invisible-zip foot included: use a regular centred zip, or buy an invisible-zip foot for low-shank Brother machines', 'No trae prensatelas de cremallera invisible: usa una cremallera normal centrada, o compra uno para máquinas Brother de vástago bajo'),
    B('No rolled-hem or blind-hem foot included: press a double-fold hem and topstitch, or blind-hem by hand', 'No trae prensatelas de dobladillo enrollado ni invisible: plancha un doble doblez y pespuntea, o haz la basta invisible a mano'),
    B('Light-duty machine: go slowly over thick seams (denim, waistbands) and turn the handwheel by hand', 'Máquina liviana: cose despacio sobre costuras gruesas (jean, pretinas) y gira el volante a mano')
  ]
};

function fabricWarnings(f, spec) {
  const w = [];
  if (!f) return w;
  const kind = (f.kind || '').toLowerCase(), weight = (f.weight || '').toLowerCase(), comp = (f.composition || '').toLowerCase() + ' ' + (f.name || '').toLowerCase();
  if (kind === 'knit' || /jersey|knit|spandex|elast|lycra|ponte|interlock|ilock/.test(comp)) w.push({ lvl: 'warn', t: B('Stretch fabric', 'Tela elástica'), d: B('Use a ballpoint or stretch needle (75/11) and a narrow zigzag so seams can stretch. Don\'t pull the fabric while sewing.', 'Usa aguja de punta bola o stretch (75/11) y un zigzag estrecho para que las costuras estiren. No jales la tela mientras coses.') });
  if (weight === 'heavy' || /denim|canvas|drill|twill|upholster/.test(comp)) w.push({ lvl: 'warn', t: B('Heavy fabric', 'Tela gruesa'), d: B('Use a jeans needle (100/16), stitch length 3, and turn the handwheel by hand over bulky seams. Avoid more than 4 layers.', 'Usa aguja para jean (100/16), largo de puntada 3, y gira el volante a mano en las partes gruesas. Evita más de 4 capas.') });
  if (/satin|chiffon|silk|seda|georgette|organza|charmeuse/.test(comp) || weight === 'sheer') w.push({ lvl: 'bad', t: B('Slippery or sheer fabric: hard for a first project', 'Tela resbalosa o transparente: difícil para empezar'), d: B('Workaround: use a microtex needle (70/10), pin a lot, put tissue paper under the seam, and use French seams. Or pick a cotton for this design first.', 'Alternativa: aguja microtex (70/10), muchos alfileres, papel de seda debajo de la costura y costura francesa. O haz este diseño primero en algodón.') });
  if (f.width && spec && (spec.skirtStyle === 'circle' || spec.skirtStyle === 'half')) {
    const need = (spec.type === 'dress' && spec.waistline === 'empire' ? 0 : 0) + spec.length + (spec.skirtStyle === 'circle' ? spec.length * 0 : 0);
    if (spec.skirtStyle === 'circle' && f.width < 2 * (spec.length + 15)) w.push({ lvl: 'warn', t: B('Fabric too narrow for one-piece circle quarters', 'Tela muy angosta para cuartos de círculo en una pieza'), d: B('The skirt pieces will need an extra seam each. The app plans this in the cutting layout; buy the metres it shows.', 'Cada pieza de falda necesitará una costura extra. Compra los metros que indica la app.') });
  }
  if (f.pattern === 'stripes' || f.pattern === 'plaid' || /check|gingham|stripe|plaid|tartan|cuadr|raya/.test(comp)) w.push({ lvl: 'warn', t: B('Stripes or checks', 'Rayas o cuadros'), d: B('Buy 30 cm extra and match the lines at the side seams before cutting the second piece.', 'Compra 30 cm extra y alinea las líneas en las costuras laterales antes de cortar la segunda pieza.') });
  return w;
}

export function designWarnings(spec, m, fabric) {
  const w = [];
  if (spec.skirtStyle === 'pencil' && spec.length > m.waistToKnee - 8 && !(fabric && fabric.kind === 'knit'))
    w.push({ lvl: 'warn', t: B('Walking room', 'Espacio para caminar'), d: B('A woven pencil skirt this long needs a back slit (vent). The workshop adds a 15 cm slit at centre back.', 'Una falda tubo tan larga en tela sin elasticidad necesita una abertura atrás. El taller agrega una abertura de 15 cm en el centro de la espalda.') });
  if ((spec.closure === 'elastic' || spec.closure === 'shirring') && spec.skirtStyle === 'pencil' && spec.type === 'skirt')
    w.push({ lvl: 'bad', t: B('Elastic + pencil skirt won\'t pull over the hips', 'Elástico + falda tubo no pasa por la cadera'), d: B('The pattern is cut as a pull-on straight skirt instead. For a real pencil shape choose a zip.', 'El molde se hace como falda recta sin cierre. Para una falda tubo de verdad elige cremallera.') });
  if (spec.closure === 'buttons') w.push({ lvl: 'ok', t: B('Buttonholes: yes, your machine can do them', 'Ojales: sí, tu máquina los hace'), d: B('The LX27NT makes 1-step buttonholes. The workshop has a practice step on a scrap first.', 'La LX27NT hace ojales en 1 paso. El taller incluye un paso de práctica en un retazo.') });
  if (spec.type === 'dress') w.push({ lvl: 'warn', t: B('Make a test version (toile) first', 'Haz primero una prueba (toile)'), d: B('Bodices are drafted from your measurements but every body is unique. Sew the bodice in cheap calico, try it on, and adjust before cutting your good fabric.', 'El corpiño se hace con tus medidas pero cada cuerpo es único. Cóselo primero en tela barata (calico), pruébalo y ajusta antes de cortar la tela buena.') });
  if (spec.skirtStyle === 'circle' || spec.skirtStyle === 'half') w.push({ lvl: 'ok', t: B('Bias hem', 'Basta al sesgo'), d: B('Hang the skirt for 24 hours before hemming; the bias parts stretch. Then trim the hem level.', 'Cuelga la falda 24 horas antes de hacer la basta; las partes al sesgo se estiran. Luego empareja el borde.') });
  return w.concat(fabricWarnings(fabric, spec));
}

export function notions(spec, m) {
  const n = [B('Polyester thread to match (1 spool)', 'Hilo de poliéster del color (1 carrete)')];
  if (spec.closure === 'zip') n.push(spec.type === 'dress' ? B('Regular zip, 55 cm (dress back)', 'Cremallera normal de 55 cm (espalda del vestido)') : B('Regular zip, 20 cm', 'Cremallera normal de 20 cm'));
  if (spec.closure === 'elastic') n.push(B(`Elastic 25 mm wide, ${Math.round(m.waist - 5)} cm`, `Elástico de 25 mm de ancho, ${Math.round(m.waist - 5)} cm`));
  if (spec.closure === 'shirring') n.push(B('Shirring elastic thread (1 reel)', 'Hilo elástico para fruncir (1 carrete)'));
  if (spec.closure === 'buttons') n.push(B('5–6 buttons, 12–15 mm', '5–6 botones de 12–15 mm'));
  if (spec.type === 'skirt' && spec.closure !== 'elastic' && spec.closure !== 'shirring') n.push(B('Iron-on interfacing 0.3 m + 1 hook & eye or button', 'Entretela adhesiva 0,3 m + 1 broche de gancho o botón'));
  if (spec.type === 'dress') n.push(B('Double-fold bias binding 12 mm, 3 m (neck and armholes)', 'Bies doble de 12 mm, 3 m (cuello y sisas)'));
  if (spec.band && spec.band.on) n.push(B(`Contrast fabric for the hem band, ${Math.ceil((spec.band.width * 2 + 6) / 10) * 10 + 20} cm`, `Tela de contraste para la franja, ${Math.ceil((spec.band.width * 2 + 6) / 10) * 10 + 20} cm`));
  n.push(B('Calico for a test version (dresses): 1.5 m', 'Calico para la prueba (vestidos): 1,5 m'));
  return spec.type === 'dress' ? n : n.slice(0, -1);
}

export function steps(spec, m, fabric) {
  const S = [], add = (t, d, mach) => S.push({ t, d, mach });
  const knit = fabric && (fabric.kind === 'knit');
  const seamStitch = knit ? B('Narrow zigzag, length 2', 'Zigzag estrecho, largo 2') : B('Straight stitch, length 2.5', 'Puntada recta, largo 2,5');
  const finish = B('Zigzag over the raw edge, length 1.5', 'Zigzag sobre el borde, largo 1,5');
  add(B('Pre-wash your fabric', 'Prelava la tela'), B('Wash and dry it the way you will wash the finished piece, then iron. Fabric shrinks the first time.', 'Lávala y sécala como lavarás la prenda terminada, luego plánchala. La tela encoge la primera vez.'));
  add(B('Prepare the pattern', 'Prepara el molde'), B('Print the pattern at 100% ("Actual size") and check the 5 cm square. Tape pages together using the corner dots (A1, A2…). Big rectangles and circle pieces are drawn straight on the fabric with the sizes shown.', 'Imprime el molde al 100% ("Tamaño real") y revisa el cuadrado de 5 cm. Une las hojas con cinta siguiendo los puntos de las esquinas (A1, A2…). Los rectángulos grandes y las piezas circulares se dibujan directo en la tela con las medidas indicadas.'));
  if (spec.type === 'dress') add(B('Sew a quick test bodice', 'Cose una prueba del corpiño'), B('Cut the bodice in calico, sew darts, shoulders and sides with long stitches, and try it on. Pinch or let out at the side seams and copy the changes to the paper pattern.', 'Corta el corpiño en calico, cose pinzas, hombros y costados con puntada larga y pruébatelo. Ajusta en los costados y pasa los cambios al molde de papel.'), B('Straight stitch, length 4 (basting)', 'Puntada recta, largo 4 (hilván)'));
  add(B('Cut', 'Corta'), B('Follow the cutting layout above. Fold the fabric right sides together, selvedges matching. Place "on fold" edges exactly on the fold, grain arrows parallel to the selvedge. Pin, cut on the solid line, and mark darts and notches with chalk.', 'Sigue el plano de corte de arriba. Dobla la tela derecho con derecho, orillos juntos. Pon los bordes "al doblez" justo en el doblez y las flechas de hilo paralelas al orillo. Sujeta con alfileres, corta por la línea sólida y marca pinzas y piquetes con tiza.'));
  if (!knit) add(B('Finish the raw edges', 'Remata los bordes'), B('Your machine has no overlocker, so zigzag the side and centre-back edges of every piece before sewing so they don\'t fray.', 'Tu máquina no es overlock, así que pasa zigzag por los bordes laterales y del centro de la espalda de cada pieza antes de coser para que no se deshilachen.'), finish);
  if (spec.type === 'dress') {
    add(B('Sew the bodice darts', 'Cose las pinzas del corpiño'), B('Fold each dart along its centre, sew from the wide end to the point, and leave long threads at the point and tie them (don\'t backstitch at the point). Press waist darts toward the centre, bust darts downward.', 'Dobla cada pinza por el centro, cose desde lo ancho hasta la punta y deja hilos largos en la punta para anudarlos (no remates en la punta). Plancha las pinzas de cintura hacia el centro y las del busto hacia abajo.'), seamStitch);
    if (spec.sleeves !== 'straps') add(B('Join the shoulders', 'Une los hombros'), B('Right sides together, sew front to back at the shoulders with 1.5 cm seams. Press open.', 'Derecho con derecho, cose delantero y espalda por los hombros con 1,5 cm de costura. Plancha abiertas.'), seamStitch);
    add(B('Sew the bodice side seams', 'Cose los costados del corpiño'), B('Sew front to back at the sides. Try it on before going further.', 'Cose delantero y espalda por los costados. Pruébatelo antes de seguir.'), seamStitch);
    if (spec.sleeves === 'straps') add(B('Make and attach the straps', 'Haz y pega los tirantes'), B('Fold each strap in half lengthwise, sew, turn right side out with a safety pin, press. Pin them at the top edge, try on to set the length, then stitch.', 'Dobla cada tirante a lo largo, cóselo, voltéalo con un gancho imperdible y plánchalo. Préndelos en el borde superior, pruébate para ajustar el largo y luego cóselos.'), seamStitch);
    if (spec.sleeves === 'cap' || spec.sleeves === 'short') add(B('Set in the sleeves', 'Pon las mangas'), B('Sew two rows of long stitches around the sleeve top, pull the bobbin threads gently to ease it, pin to the armhole matching the top dot to the shoulder seam, and sew slowly. Use the free arm to hem the sleeves.', 'Haz dos filas de puntada larga en la copa de la manga, jala suavemente los hilos de la bobina para embeber, prende a la sisa haciendo coincidir el punto con la costura del hombro y cose despacio. Usa el brazo libre para la basta de la manga.'), B('Straight stitch, length 4 to ease, then 2.5', 'Recta largo 4 para embeber, luego 2,5'));
    add(B('Finish neckline and armholes with bias binding', 'Termina cuello y sisas con bies'), B('Open the bias binding, pin its edge to the neckline right sides together, stitch in the first fold, then wrap it to the inside and topstitch close to the edge. Same for armholes. This is easier than facings for a beginner.', 'Abre el bies, préndelo al escote derecho con derecho, cose sobre el primer doblez, luego dóblalo hacia adentro y pespuntea cerca del borde. Igual en las sisas. Es más fácil que las vistas para principiantes.'), seamStitch);
  }
  // skirt body
  const st = spec.waistline === 'none' && spec.type === 'dress' ? 'shift' : spec.skirtStyle;
  if (st === 'pencil' || st === 'straight' || st === 'aline') {
    if (spec.type === 'skirt' || spec.waistline !== 'none') add(B('Sew the skirt darts', 'Cose las pinzas de la falda'), B('Sew each dart from the waist down to its point; tie the threads at the point. Press toward the centre.', 'Cose cada pinza desde la cintura hasta la punta y anuda los hilos. Plancha hacia el centro.'), seamStitch);
  }
  if (st === 'gathered') add(B('Gather the skirt', 'Frunce la falda'), B('Sew two rows of long stitches 1 cm and 1.5 cm from the top edge, leaving long tails. Pull the bobbin threads to gather until the top matches the waist (or bodice). Spread the gathers evenly.', 'Haz dos filas de puntada larga a 1 y 1,5 cm del borde superior, dejando hilos largos. Jala los hilos de la bobina para fruncir hasta que mida igual que la cintura (o el corpiño). Reparte el frunce parejo.'), B('Straight stitch, length 4 (longest)', 'Puntada recta, largo 4 (la más larga)'));
  if (spec.pockets) add(B('Add in-seam pockets', 'Agrega bolsillos en la costura'), B('Sew a pocket bag to each side edge of front and back, 5 cm below the waist, right sides together, 1 cm seam. Press the bags outward. When you sew the side seams, sew around the pocket bags.', 'Cose una bolsa a cada borde lateral del delantero y la espalda, 5 cm bajo la cintura, derecho con derecho, a 1 cm. Plancha las bolsas hacia afuera. Al coser los costados, cose alrededor de las bolsas.'), seamStitch);
  if (spec.type === 'dress' && spec.waistline !== 'none') add(B('Join skirt to bodice', 'Une la falda al corpiño'), B('Sew the skirt side seams first (leave the centre back open for the zip). Then pin the skirt to the bodice at the waist, right sides together, matching side seams, and sew. Zigzag the seam allowances together and press up.', 'Cose primero los costados de la falda (deja abierto el centro de la espalda para la cremallera). Luego prende la falda al corpiño por la cintura, derecho con derecho, con los costados alineados, y cose. Pasa zigzag a las dos pestañas juntas y plancha hacia arriba.'), seamStitch);
  // closures
  if (spec.skirtStyle === 'pencil' && spec.length > m.waistToKnee - 8 && !knit) add(B('Leave a walking slit', 'Deja una abertura para caminar'), B('When sewing the centre-back seam, stop 15 cm above the hem and backstitch. Press the allowances open, fold them under 1 cm and topstitch around the opening.', 'Al coser el centro de la espalda, detente 15 cm antes de la basta y remata. Plancha las pestañas abiertas, dóblalas 1 cm y pespuntea alrededor de la abertura.'), seamStitch);
  if (spec.closure === 'zip') add(B('Insert the zip (centred method)', 'Pon la cremallera (método centrado)'), B(`Sew the centre-back seam from the hem up to ${spec.type === 'dress' ? '55' : '20'} cm below the top, backstitch, then baste the opening closed (length 4). Press open, place the zip face-down on the seam, and sew down each side and across the bottom with the zipper foot. Unpick the basting.`, `Cose el centro de la espalda desde abajo hasta ${spec.type === 'dress' ? '55' : '20'} cm antes del borde superior, remata y luego hilvana la abertura (largo 4). Plancha abierta, pon la cremallera boca abajo sobre la costura y cose cada lado y el final con el prensatelas de cremallera. Quita el hilván.`), B('Zipper foot, straight stitch 2.5', 'Prensatelas de cremallera, recta 2,5'));
  if (spec.closure === 'buttons') {
    add(B('Practise a buttonhole on a scrap', 'Practica un ojal en un retazo'), B('Iron interfacing onto a scrap of your fabric (2 layers). Attach the buttonhole foot, put your button in the foot\'s button holder, pull the buttonhole lever down, choose the buttonhole stitch and sew. The machine finishes it in one go. Open with a seam ripper and a pin across the end so you don\'t cut too far.', 'Pega entretela en un retazo de tu tela (2 capas). Pon el prensatelas de ojales, coloca el botón en su soporte, baja la palanca de ojales, elige la puntada de ojal y cose. La máquina lo hace de una vez. Ábrelo con el descosedor y un alfiler al final para no cortar de más.'), B('Buttonhole foot, 1-step buttonhole stitch', 'Prensatelas de ojales, puntada de ojal en 1 paso'));
    add(B('Make the buttonholes and sew the buttons', 'Haz los ojales y cose los botones'), B('Mark buttonholes from the pattern on the interfaced button stand. Sew them, open them, then mark through each one to place the buttons and sew the buttons by hand.', 'Marca los ojales del molde sobre la tira con entretela. Cóselos, ábrelos y marca a través de cada uno dónde van los botones; cóselos a mano.'));
  }
  if (spec.closure === 'shirring') add(B('Shirr the back', 'Haz el nido de abeja en la espalda'), B('Wind shirring elastic onto the bobbin by hand without stretching it. Normal thread on top. Sew rows 1 cm apart on the right side, holding the fabric flat. Then steam with the iron: it shrinks up. Test on a scrap first; if it doesn\'t gather, tighten bobbin tension slightly or use a longer stitch.', 'Enrolla el hilo elástico en la bobina a mano sin estirarlo. Hilo normal arriba. Cose filas a 1 cm por el derecho manteniendo la tela plana. Luego echa vapor con la plancha: se encoge. Prueba primero en un retazo; si no frunce, alarga la puntada.'), B('Straight stitch, length 3–4', 'Puntada recta, largo 3–4'));
  if (!(spec.type === 'dress' && spec.waistline !== 'none')) add(B('Sew the side seams', 'Cose los costados'), B('Right sides together, sew the side seams with 1.5 cm allowance and press them open.', 'Derecho con derecho, cose los costados a 1,5 cm y plancha abiertas.'), seamStitch);
  if (spec.type === 'skirt') {
    if (spec.closure === 'elastic' || spec.closure === 'shirring') add(B('Make the elastic casing', 'Haz la jareta para el elástico'), B(`Fold the top edge down 1 cm, then 2.5 cm, press, and stitch close to the lower fold, leaving a 5 cm gap. Thread ${Math.round(m.waist - 5)} cm of elastic through with a safety pin, overlap the ends 2 cm and zigzag them together, then close the gap.`, `Dobla el borde superior 1 cm y luego 2,5 cm, plancha y cose cerca del doblez inferior dejando 5 cm abiertos. Pasa ${Math.round(m.waist - 5)} cm de elástico con un gancho imperdible, superpone las puntas 2 cm y únelas con zigzag, luego cierra la abertura.`), seamStitch);
    else add(B('Attach the waistband', 'Pon la pretina'), B('Iron interfacing on the waistband. Sew one long edge to the skirt top, right sides together. Fold the band in half to the inside, fold under the raw edge, and stitch from the outside right in the seam line ("stitch in the ditch"). Finish the overlap with a hook & eye or a buttonhole.', 'Pega la entretela a la pretina. Cose un borde largo a la parte superior de la falda, derecho con derecho. Dobla la pretina a la mitad hacia adentro, dobla el borde crudo y cose por fuera justo en la costura. Cierra el traslape con un broche o un ojal.'), seamStitch);
  }
  if (spec.band && spec.band.on) add(B('Attach the contrast band', 'Pega la franja de contraste'), B('Join the band pieces into a loop the size of the hem. Fold it in half lengthwise (wrong sides together) and press. Pin the raw edges to the skirt hem, right sides together, sew, zigzag, and press the band down. Topstitch above the seam.', 'Une las piezas de la franja en un aro del tamaño de la basta. Dóblala a lo largo (revés con revés) y plancha. Prende los bordes a la basta, derecho con derecho, cose, pasa zigzag y plancha la franja hacia abajo. Pespuntea por encima de la costura.'), seamStitch);
  if (spec.skirtStyle === 'circle' || spec.skirtStyle === 'half') add(B('Let it hang 24 hours', 'Déjala colgar 24 horas'), B('Hang the garment overnight, then try it on and trim the hem level with a ruler from the floor.', 'Cuelga la prenda una noche, pruébatela y empareja la basta midiendo desde el piso.'));
  if (!(spec.band && spec.band.on)) add(B('Hem', 'Haz la basta'), spec.skirtStyle === 'circle' || spec.skirtStyle === 'half'
    ? B('Curved hems need a narrow hem: stitch 1 cm from the edge, press up along the stitching, press up again, and stitch close to the fold.', 'Las bastas curvas necesitan una basta angosta: cose a 1 cm del borde, plancha hacia arriba siguiendo la costura, dobla otra vez y cose cerca del doblez.')
    : B('Try on and mark the length. Press up 1 cm, then 2 cm, pin and topstitch close to the fold. (No blind-hem foot included: this topstitched hem is the easy workaround.)', 'Pruébatela y marca el largo. Dobla 1 cm, luego 2 cm, prende y pespuntea cerca del doblez. (No trae prensatelas de basta invisible: esta basta pespunteada es la alternativa fácil.)'), seamStitch);
  if (spec.belt && spec.belt.on) add(B('Make the sash', 'Haz el lazo'), B('Join the two sash pieces at one short end, fold in half lengthwise right sides together, sew leaving a gap, turn, press and close the gap by hand.', 'Une las dos piezas del lazo por un extremo, dóblalo a lo largo derecho con derecho, cose dejando una abertura, voltea, plancha y cierra a mano.'), seamStitch);
  add(B('Final press and photo!', '¡Planchado final y foto!'), B('Press everything, snip loose threads, try it on and take a photo. Mark the design as Made so it moves into your Wardrobe.', 'Plancha todo, corta hilos sueltos, pruébatela y tómate una foto. Marca el diseño como Hecho para que pase a tu Armario.'));
  return S;
}

export function plan(spec, m, fabric) {
  const pieces = allPieces(m, spec);
  const y = cutLayout(pieces, fabric && fabric.width ? fabric.width : 140);
  return {
    pieces, layout: y, metres: y.metres, tooWide: y.tooWide, hem: Math.round(estimateHem(m, spec)),
    difficulty: difficulty(spec), hours: difficulty(spec) * 2 + (spec.type === 'dress' ? 2 : 0),
    warnings: designWarnings(spec, m, fabric), notions: notions(spec, m), steps: steps(spec, m, fabric)
  };
}
