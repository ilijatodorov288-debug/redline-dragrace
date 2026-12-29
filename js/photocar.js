/*
 * Cars drawn from a photo-real side view instead of the vector painter. A picture is used as supplied and
 * cut into layers when it loads: the body with its wheel arches open, what shows behind the wheels, and
 * for each wheel what turns (spokes and hub) apart from what does not (tyre, brake, rim ring). A body kit
 * is either a transparent overlay laid on that body, or a whole picture of the car with measurements of
 * its own. Single parts and their materials are fitted by G.BODY.
 */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // The five wheel bolts, evenly spaced, the first `deg` round from three o'clock.
  const five = ([u, v], r, deg) => [0, 1, 2, 3, 4].map((i) => [u + r * Math.cos((deg + i * 72) * RAD), v + r * Math.sin((deg + i * 72) * RAD)]);

  // Everything here is measured on the picture, in its own pixels. For painting a factory wheel: its cap
  // radius, the middles of its bolts and their radius, and the two edges of its lip.
  const CARS = {
    aventador: {
      src: 'img/aventador.png',
      x0: 38, ground: 646.6, ppc: 4.389, // the tail tip, the road, and pixels per cm of the 4.78 m car
      paint: '#f55a06', // the factory colour, which shows the picture untouched
      base: [245, 78, 2], // the middle of its body orange, the reference for a respray
      wheels: {
        rear: {
          hub: [390, 475.2], rim: [383.6, 475.8], tyre: [384.4, 475.2, 171.8], ring: 130,
          cap: 17, bolts: five([390, 475.2], 24.5, -131), bolt: 4.5, lip: [121, 139],
          keep: [24, 119], // a caliper respray leaves the hub badge and the lip's orange pinstripe alone
          // Each spoke: the angle of its pair, which side, and how far its two edges sit off the template.
          spokes: [[48.55, -1, -1, 1.4], [48.55, 1, 0.8, -1.8], [117.8, -1, -0.4, 3.4], [117.8, 1, 1.6, -1.2], [192.75, -1, -2.2, 1.4], [192.75, 1, 2.2, 0.8], [266.2, -1, 0.4, 3.8], [266.2, 1, 0.7, -3.6], [335.45, -1, -2, 0.8], [335.45, 1, 1.6, -3.2]],
          // The inner edge of the wheel arch, where the paint starts.
          arch: [[542, 660], [542, 590], [549, 570], [554, 555], [559, 539], [564, 523], [567, 507], [570, 491], [567, 475], [563, 460], [559, 444], [554, 430], [550, 415], [544, 401], [538, 386], [531, 373], [523, 359], [513, 346], [502, 336], [489, 326], [476, 317], [461, 310], [447, 304], [431, 300], [416, 297], [400, 294], [384, 293], [368, 293], [352, 294], [336, 296], [320, 299], [304, 304], [288, 309], [274, 317], [260, 327], [251, 335], [238, 353], [229, 367], [222, 381], [215, 396], [210, 412], [205, 427], [201, 443], [201, 459], [200, 475], [201, 491], [203, 507], [206, 523], [215, 548], [224, 580], [232, 660]],
        },
        front: {
          hub: [1675, 480.2], rim: [1676.4, 480.4], tyre: [1673.7, 483.1, 163.2], ring: 127.5,
          cap: 17, bolts: five([1675, 480.2], 24.5, -110), bolt: 4.5, lip: [121, 139],
          keep: [24, 119],
          spokes: [[69.9, -1, -2.8, 2], [69.9, 1, 0.8, -3.2], [140.5, -1, -1.8, -2], [140.5, 1, 1.2, 0.2], [214, -1, -1.8, 2.2], [214, 1, 1, -1.4], [285.2, -1, -2.1, 1.4], [285.2, 1, -0.6, -0.6], [355.65, -1, 0.2, -0.2], [355.65, 1, 0.8, -1.2]],
          arch: [[1835, 660], [1835, 590], [1839, 570], [1844, 555], [1847, 546], [1851, 531], [1852, 514], [1852, 499], [1851, 483], [1850, 468], [1848, 452], [1844, 437], [1840, 423], [1835, 408], [1828, 394], [1820, 380], [1812, 367], [1801, 355], [1790, 344], [1778, 334], [1765, 325], [1751, 317], [1736, 311], [1721, 306], [1706, 302], [1690, 300], [1674, 299], [1658, 299], [1641, 300], [1626, 303], [1610, 308], [1595, 314], [1580, 321], [1567, 330], [1554, 340], [1542, 352], [1532, 364], [1524, 379], [1518, 393], [1513, 408], [1508, 423], [1505, 438], [1502, 453], [1500, 468], [1498, 483], [1497, 499], [1497, 514], [1499, 530], [1504, 545], [1512, 570], [1518, 590], [1518, 660]],
        },
      },
      // The front intake an intercooler shows in.
      intake: [[2040, 437], [2090, 447], [2064, 456], [2052, 492], [2076, 534], [2012, 537], [2004, 527]],
      bottle: [176, 94], // cm: a nitrous bottle seen through the rear quarter glass
      // The open cockpit: where the player's head goes, and the part of the picture it shows in (above the
      // door, short of the windscreen frame). `head` is its height.
      seat: { at: [1085, 138], head: 108, clip: [[945, 0], [1192, 0], [1192, 265], [945, 240]] },
      // Overlay n is img/<car>-kit<n>.png. u, v is where its corner sits on the picture, in picture pixels
      // (negative is behind the tail); `clear` is how far its lowest part stands off the road, in cm; `keep`
      // are discs [u, v, r] a respray must leave alone: the brass on the wheelie bar wheels.
      kits: [
        { name: 'OEM+', price: 5000, u: 35, v: 442, clear: 5.8 },
        { name: 'Street', price: 7500, u: 37, v: 165, clear: 7.7 },
        { name: 'JDM', price: 15000, u: -14, v: 48, clear: 5.6 },
        { name: 'Race', price: 18000, u: -60, v: 4, clear: 4.9 },
        { name: 'Widebody', price: 22000, u: 31, v: 213, clear: 4.5 },
        { name: 'Drag', price: 12000, u: -307, v: 181, clear: 7.7, keep: [[-227, 555, 48], [-121, 500, 36]] },
      ],
    },
    chiron: {
      src: 'img/chiron.webp',
      x0: 32, ground: 678.5, ppc: 4.75,
      paint: '#0f8cfb',
      base: [0, 143, 253], // the light blue of its two tones; the navy follows as a darker shade of any paint
      blue: true,
      wheels: {
        rear: { tyre: [421.5, 493, 186.5], arch: [[231, 540], [227, 513], [226, 486], [228, 459], [235, 432], [247, 408], [262, 385], [280, 365], [299, 347], [321, 332], [344, 320], [369, 311], [395, 306], [421, 304], [448, 305], [474, 310], [499, 318], [524, 330], [547, 344], [568, 362], [586, 382], [601, 405], [613, 431], [621, 458], [626, 486], [626, 514], [622, 543], [578, 602], [544, 639], [502, 666], [455, 681], [405, 683], [356, 672], [312, 649], [276, 615], [249, 574]] },
        front: { tyre: [1751.5, 500, 179.5], arch: [[1554, 549], [1558, 520], [1560, 493], [1564, 467], [1572, 442], [1583, 418], [1598, 397], [1615, 377], [1635, 361], [1656, 348], [1679, 337], [1703, 330], [1727, 326], [1752, 324], [1776, 326], [1800, 331], [1823, 339], [1846, 349], [1866, 363], [1886, 379], [1902, 398], [1917, 419], [1929, 442], [1938, 467], [1943, 493], [1946, 520], [1960, 552], [1902, 605], [1869, 641], [1829, 666], [1783, 681], [1736, 683], [1689, 672], [1646, 650], [1611, 618], [1585, 578]] },
      },
      // Its wheels were taken apart beforehand: a sheet of base, turning face and rim for each.
      atlas: {
        src: 'img/chiron-wheels.webp',
        rear: { y: 0, size: 382, at: [424, 494], r: 186.5, hub: [426.4, 493.4], rim: [423.5, 493.5], cap: 21, bolts: [[425.4, 526.4], [393.6, 499], [410.4, 465], [444, 465.4], [459, 498.4]], bolt: 6, lip: [143, 150] },
        front: { y: 382, size: 368, at: [1753, 500], r: 179.5, hub: [1753.4, 500], rim: [1753, 500.5], cap: 20, bolts: [[1753, 532.6], [1722.4, 506], [1736, 473], [1770, 472.6], [1784, 506.6]], bolt: 6, lip: [137, 143.5] },
      },
      // The side glass, round the mirror: tint goes here, a respray stays out, and the driver shows in it.
      glass: [[707, 260], [711, 235], [722, 215], [737, 198], [760, 180], [793, 165], [850, 148], [917, 135], [983, 129], [1050, 125], [1117, 127], [1183, 133], [1250, 145], [1303, 160], [1343, 177], [1383, 195], [1405, 207], [1375, 204], [1345, 207], [1332, 220], [1330, 246], [933, 253], [707, 258]],
      lamp: [[1967, 350], [2023, 352], [2042, 358], [2047, 398], [2000, 397], [1978, 380], [1968, 362]],
      intake: [[1975, 482], [2095, 478], [2085, 540], [1995, 545]],
      bottle: [153, 92],
      seat: { at: [1075, 140], head: 105, glazed: true },
      // Kit n is a whole picture of the car, with its own headlight outline. `fit` maps the factory picture's
      // pixels onto it (x scale and shift, then y), `mouths` are its exhaust pipes [u, v, r], `metal` their
      // heat-tinted steel.
      kits: [
        { name: 'JDM', price: 15000, src: 'img/chiron-kit1.webp',
          lamp: [[742, 120], [765, 121], [773, 123], [775, 141], [755, 140], [746, 133], [742, 125]], x0: 27.6, ground: 244.0, ppc: 1.7321, clear: 4.6,
          fit: [0.3709, 5.5, 0.3899, -18.9], mouths: [[12, 193, 10], [32, 199, 11]], metal: [[12, 193, 13], [32, 199, 14], [48, 201, 11]],
          wheels: { rear: { tyre: [170.0, 174.0, 70.0], arch: [[101, 199], [98, 189], [97, 179], [97, 169], [98, 159], [101, 149], [106, 140], [112, 132], [118, 124], [126, 118], [134, 112], [143, 108], [153, 105], [163, 104], [172, 103], [182, 104], [192, 106], [202, 109], [210, 114], [219, 120], [227, 126], [233, 134], [239, 143], [243, 153], [246, 163], [247, 174], [246, 185], [245, 195], [231, 216], [218, 231], [201, 241], [183, 247], [164, 248], [145, 244], [128, 235], [113, 222], [103, 205]] }, front: { tyre: [655.0, 175.0, 69.0], arch: [[578, 203], [579, 191], [581, 180], [582, 170], [584, 160], [587, 150], [592, 141], [598, 133], [604, 126], [612, 120], [621, 115], [629, 112], [639, 109], [648, 108], [657, 107], [667, 108], [676, 111], [685, 114], [693, 118], [701, 124], [708, 130], [714, 138], [720, 146], [724, 155], [727, 165], [729, 175], [731, 186], [734, 198], [715, 217], [702, 231], [686, 241], [668, 247], [649, 248], [630, 244], [613, 235], [599, 222], [589, 206]] } } },
        { name: 'Race', price: 18000, src: 'img/chiron-kit2.webp',
          lamp: [[753, 129], [776, 129], [784, 132], [786, 150], [767, 149], [758, 142], [754, 134]], x0: 48.8, ground: 253.0, ppc: 1.7179, clear: 2.9,
          fit: [0.3615, 33.6, 0.3968, -11.3], mouths: [[31, 188, 10], [51, 192, 11]], metal: [[31, 188, 13], [51, 192, 14], [67, 194, 11]],
          wheels: { rear: { tyre: [190.0, 184.0, 69.0], arch: [[122, 209], [119, 199], [118, 189], [118, 179], [119, 169], [122, 159], [127, 150], [132, 142], [139, 135], [147, 128], [155, 123], [164, 119], [173, 116], [183, 114], [192, 114], [202, 115], [212, 117], [221, 120], [230, 125], [238, 130], [246, 137], [252, 145], [258, 154], [262, 163], [264, 174], [266, 184], [265, 195], [264, 205], [250, 226], [237, 240], [221, 250], [203, 256], [184, 257], [165, 253], [148, 244], [134, 231], [124, 215]] }, front: { tyre: [671.0, 184.0, 69.0], arch: [[594, 212], [595, 200], [597, 189], [598, 179], [600, 169], [603, 159], [608, 150], [614, 142], [620, 135], [628, 129], [637, 124], [645, 121], [655, 118], [664, 117], [673, 116], [683, 118], [692, 120], [701, 123], [709, 127], [717, 133], [724, 139], [730, 147], [736, 155], [740, 164], [743, 174], [745, 184], [747, 195], [750, 207], [731, 226], [718, 240], [702, 250], [684, 256], [665, 257], [646, 253], [629, 244], [615, 231], [605, 215]] } } },
        { name: 'Widebody', price: 22000, src: 'img/chiron-kit3.webp',
          lamp: [[761, 117], [783, 118], [790, 121], [792, 138], [774, 138], [765, 130], [761, 122]],
          atlas: {
            src: 'img/chiron-kit3-wheels.webp',
            rear: { y: 0, size: 154, at: [174, 174], r: 72.5, hub: [174, 174], rim: [174, 174], cap: 8, bolts: five([174, 174], 13, 90), bolt: 2.5, lip: [44, 57] },
            front: { y: 154, size: 152, at: [683, 175], r: 71.5, hub: [683, 175], rim: [683, 175], cap: 8, bolts: five([683, 175], 13, 90), bolt: 2.5, lip: [44, 57] },
          }, x0: 24.6, ground: 246.5, ppc: 1.8179, clear: 2.5,
          fit: [0.3529, 32.1, 0.3922, -21.8], mouths: [[13, 195, 10], [30, 203, 11]], metal: [[13, 195, 13], [30, 203, 14], [46, 205, 11]],
          wheels: { rear: { tyre: [174.0, 174.0, 72.5], arch: [[99, 201], [97, 190], [97, 179], [99, 169], [104, 159], [108, 150], [112, 141], [119, 134], [127, 128], [134, 122], [142, 118], [150, 115], [159, 113], [168, 112], [176, 112], [185, 113], [193, 116], [201, 118], [209, 122], [216, 127], [224, 132], [230, 139], [236, 146], [240, 155], [244, 164], [250, 174], [251, 185], [251, 196], [237, 218], [223, 233], [206, 243], [187, 249], [167, 250], [148, 246], [130, 237], [115, 223], [105, 206]] }, front: { tyre: [683.0, 175.0, 71.5], arch: [[608, 202], [608, 191], [611, 180], [612, 170], [615, 161], [619, 152], [625, 144], [630, 137], [638, 131], [644, 126], [652, 121], [660, 117], [668, 115], [676, 114], [685, 113], [694, 113], [703, 115], [711, 117], [720, 120], [728, 125], [735, 131], [742, 138], [748, 146], [753, 155], [756, 165], [757, 175], [739, 183], [738, 191], [745, 218], [732, 233], [715, 243], [696, 249], [676, 250], [657, 246], [640, 237], [625, 224], [615, 207]] } } },
        { name: 'OEM+', price: 5000, src: 'img/chiron-kit4.webp',
          lamp: [[734, 117], [758, 117], [765, 120], [768, 138], [748, 138], [739, 130], [735, 122]], x0: 14.0, ground: 246.5, ppc: 1.7643, clear: 6.5,
          fit: [0.3723, -2.4, 0.399, -22.6], mouths: [[14, 199, 10], [31, 205, 11]], metal: [[14, 199, 13], [31, 205, 14], [47, 207, 11]],
          wheels: { rear: { tyre: [159.0, 174.0, 72.5], arch: [[88, 200], [84, 190], [83, 179], [83, 169], [84, 158], [88, 148], [92, 139], [99, 130], [106, 122], [113, 116], [122, 110], [131, 106], [141, 103], [151, 101], [162, 100], [172, 101], [182, 104], [192, 107], [201, 112], [210, 118], [218, 125], [224, 133], [230, 142], [234, 152], [237, 163], [239, 174], [238, 185], [236, 196], [222, 218], [208, 233], [191, 243], [172, 249], [152, 250], [133, 246], [115, 237], [100, 223], [90, 206]] }, front: { tyre: [653.0, 176.0, 70.5], arch: [[575, 204], [576, 192], [577, 181], [578, 171], [580, 160], [584, 151], [588, 142], [594, 133], [601, 126], [609, 120], [618, 115], [627, 111], [636, 109], [646, 107], [655, 107], [665, 108], [674, 110], [683, 114], [692, 118], [700, 124], [708, 130], [714, 138], [719, 146], [724, 156], [727, 166], [729, 176], [731, 187], [734, 199], [714, 219], [701, 233], [684, 244], [666, 249], [647, 250], [628, 246], [610, 237], [596, 224], [585, 207]] } } },
        { name: 'Drag', price: 12000, src: 'img/chiron-kit5.webp',
          lamp: [[772, 142], [793, 143], [800, 145], [802, 163], [784, 162], [776, 155], [772, 147]],
          atlas: {
            src: 'img/chiron-kit5-wheels.webp',
            rear: { y: 0, size: 166, at: [249, 187], r: 78.5, hub: [249, 187], rim: [249, 187], cap: 7, bolts: five([249, 187], 11, 90), bolt: 2, lip: [34, 37] },
            front: { y: 166, size: 140, at: [702, 200], r: 65.8, hub: [702, 200], rim: [702, 200], cap: 7, bolts: five([702, 200], 11, 90), bolt: 2, lip: [40, 46] },
          }, x0: 115.3, ground: 265.8, ppc: 1.6208, clear: 3.6,
          fit: [0.3374, 93.0, 0.3854, -8.4], mouths: [[531, 234, 11]], metal: [[531, 234, 15], [548, 233, 14], [565, 232, 13], [582, 232, 12], [598, 232, 11]],
          wheels: { rear: { tyre: [248.6, 187.3, 78.5], arch: [[171, 216], [168, 204], [166, 193], [166, 182], [168, 170], [171, 159], [177, 149], [183, 139], [184, 125], [194, 117], [204, 111], [216, 106], [228, 103], [240, 102], [252, 102], [263, 104], [275, 107], [285, 113], [294, 119], [304, 126], [314, 132], [321, 142], [325, 154], [329, 164], [332, 176], [334, 187], [334, 199], [333, 212], [316, 235], [302, 250], [283, 262], [263, 269], [241, 269], [220, 265], [201, 255], [185, 240], [174, 222]] }, front: { tyre: [702.4, 200.0, 65.8], arch: [[629, 227], [634, 214], [635, 205], [636, 195], [637, 186], [640, 177], [643, 169], [648, 161], [654, 153], [661, 147], [668, 141], [677, 136], [686, 133], [695, 132], [705, 132], [714, 133], [723, 136], [732, 139], [740, 144], [747, 150], [753, 157], [758, 165], [762, 173], [766, 182], [768, 191], [769, 200], [769, 209], [769, 219], [760, 240], [747, 253], [732, 263], [715, 269], [696, 270], [679, 266], [662, 257], [649, 245], [639, 229]] } } },
        { name: 'Street', price: 7500, src: 'img/chiron-kit6.webp',
          lamp: [[753, 127], [776, 128], [784, 130], [786, 148], [767, 147], [758, 140], [753, 132]], x0: 18.5, ground: 251.0, ppc: 1.8071, clear: 5.0,
          fit: [0.3644, 12.0, 0.39, -17.7], mouths: [[13, 199, 10], [30, 204, 11]], metal: [[13, 199, 13], [30, 204, 14], [46, 206, 11]],
          wheels: { rear: { tyre: [167.0, 178.0, 73.0], arch: [[95, 204], [92, 194], [91, 183], [90, 173], [92, 162], [95, 152], [100, 142], [106, 134], [113, 126], [121, 119], [130, 114], [139, 109], [149, 106], [159, 104], [170, 104], [180, 105], [190, 107], [200, 111], [209, 115], [218, 121], [226, 128], [233, 137], [239, 146], [243, 156], [246, 167], [247, 178], [247, 189], [245, 200], [230, 222], [216, 237], [200, 248], [180, 254], [160, 255], [141, 250], [123, 241], [108, 227], [97, 211]] }, front: { tyre: [673.0, 183.0, 68.0], arch: [[597, 210], [598, 199], [600, 188], [601, 178], [603, 168], [606, 159], [610, 150], [616, 142], [623, 135], [631, 129], [639, 124], [648, 120], [657, 118], [666, 117], [675, 116], [685, 117], [694, 120], [702, 123], [711, 127], [718, 133], [726, 139], [732, 146], [737, 154], [741, 163], [744, 173], [746, 183], [748, 194], [751, 205], [732, 224], [719, 238], [703, 248], [686, 254], [667, 255], [648, 251], [632, 242], [618, 229], [608, 213]] } } },
      ],
    },
    f458: {
      src: 'img/fiamma.webp',
      x0: 22, ground: 661, ppc: 4.58, // the tail, the road, and pixels per cm of the picture
      paint: '#e01010',
      base: [226, 3, 6], // its body red in open light
      sealed: true,
      wheels: { rear: { tyre: [377.0, 468.0, 192.0], arch: [[575.7, 468.0], [573.2, 499.1], [566.0, 529.4], [554.0, 558.2], [537.7, 584.8], [517.5, 608.5], [493.8, 628.7], [467.2, 645.0], [438.4, 657.0], [408.1, 664.2], [377.0, 666.7], [345.9, 664.2], [315.6, 657.0], [286.8, 645.0], [260.2, 628.7], [236.5, 608.5], [216.3, 584.8], [200.0, 558.2], [188.0, 529.4], [180.8, 499.1], [178.3, 468.0], [180.8, 436.9], [188.0, 406.6], [200.0, 377.8], [216.3, 351.2], [236.5, 327.5], [260.2, 307.3], [286.8, 291.0], [315.6, 279.0], [345.9, 271.8], [377.0, 269.3], [408.1, 271.8], [438.4, 279.0], [467.2, 291.0], [493.8, 307.3], [517.5, 327.5], [537.7, 351.2], [554.0, 377.8], [566.0, 406.6], [573.2, 436.9]] }, front: { tyre: [1686.0, 474.0, 186.2], arch: [[1878.8, 474.0], [1876.5, 504.2], [1869.4, 533.6], [1857.8, 561.5], [1842.0, 587.3], [1822.4, 610.4], [1799.3, 630.0], [1773.5, 645.8], [1745.6, 657.4], [1716.2, 664.5], [1686.0, 666.8], [1655.8, 664.5], [1626.4, 657.4], [1598.5, 645.8], [1572.7, 630.0], [1549.6, 610.4], [1530.0, 587.3], [1514.2, 561.5], [1502.6, 533.6], [1495.5, 504.2], [1493.2, 474.0], [1495.5, 443.8], [1502.6, 414.4], [1514.2, 386.5], [1530.0, 360.7], [1549.6, 337.6], [1572.7, 318.0], [1598.5, 302.2], [1626.4, 290.6], [1655.8, 283.5], [1686.0, 281.2], [1716.2, 283.5], [1745.6, 290.6], [1773.5, 302.2], [1799.3, 318.0], [1822.4, 337.6], [1842.0, 360.7], [1857.8, 386.5], [1869.4, 414.4], [1876.5, 443.8]] } },
      atlas: {
        src: 'img/fiamma-wheels.webp',
        rear: { y: 0, size: 398, at: [377.0, 468.0], r: 192.0, hub: [377.0, 468.0], rim: [377.0, 468.0], cap: 39.2, bolts: [[377.0, 468.0]], bolt: 0.1, lip: [129.2, 150.3], mask: true },
        front: { y: 398, size: 386, at: [1686.0, 474.0], r: 186.2, hub: [1686.0, 474.0], rim: [1686.0, 474.0], cap: 39.2, bolts: [[1686.0, 474.0]], bolt: 0.1, lip: [125.6, 146.1], mask: true },
      },
      glass: [[500.9, 173.2], [584.3, 108.9], [894.9, 98.9], [958.3, 153.2], [929.1, 93.1], [941.6, 86.4], [1113.6, 181.6], [1064.3, 201.6], [929.1, 93.1], [958.3, 153.2], [906.6, 158.2], [906.6, 194.1], [510.9, 174.1]],
      lamp: [[1907.5, 336.8], [2092.0, 340.2], [2087.0, 376.9], [1946.7, 375.2]],
      tail: [[61.8, 183.2], [86.8, 223.3], [55.1, 341.8], [36.7, 346.9], [63.4, 223.3]],
      intake: [[1966.7, 510.5], [2006.8, 425.3], [2063.6, 403.6], [2033.5, 483.8]],
      bottle: [121, 108],
      seat: { at: [755.5, 104.8], head: 87, glazed: true },
      kits: [],
    },
  };

  // A spoke's outer and inner edge, in degrees from the middle of its pair, by radius.
  const AT = [30, 40, 60, 75, 90, 110, 140];
  const OUTER = [31, 30.3, 30, 27, 24.6, 22.2, 21];
  const INNER = [13, 15.5, 17.8, 18, 18, 17.6, 17.4];
  const HUB = 45; // inside this everything turns, on a wheel cut here

  const layers = {};
  let loading = null, dressing = null;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  const trace = (ctx, points) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  // Halving first keeps thin lines and spokes from breaking up when a picture is drawn small.
  function shrink(src, w, h) {
    let from = src;
    while (from.width >= w * 2 && from.height >= h * 2) {
      const half = canvas(from.width / 2, from.height / 2);
      half.getContext('2d').drawImage(from, 0, 0, half.width, half.height);
      from = half;
    }
    const out = canvas(w, h);
    const ctx = out.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, out.width, out.height);
    return out;
  }

  // ---------- loading and cutting ----------
  const decode = (blob) => (window.createImageBitmap ? createImageBitmap(blob) : still(blob));
  const still = (blob) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('not a picture'));
    img.src = URL.createObjectURL(blob);
  });
  const picture = (src) => fetch(src)
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then((bytes) => decode(new Blob([bytes], { type: src.endsWith('.webp') ? 'image/webp' : 'image/png' })));
  const missed = (what) => (e) => console.warn('car picture not loaded:', what, e.message);

  // A car or a kit that fails to load is left out: the car then draws without it.
  const hold = (car, spec) => Promise.all([picture(spec.src || car.src), spec.atlas && picture(spec.atlas.src)]);
  function load() {
    loading = loading || Promise.all(Object.entries(CARS).map(([id, car]) => hold(car, car)
      .then(([img, sheet]) => { layers[id] = { stock: factory(car, img, sheet), kits: {} }; })
      .catch(missed(id))));
    return loading;
  }

  // Kits come after the cars, so that nothing waits on parts most cars are not wearing.
  function loadKits() {
    dressing = dressing || load().then(() => Promise.all([G.BODY.load(), ...Object.entries(CARS).flatMap(([id, car]) => (layers[id] ? car.kits || [] : [])
      .map((kit, i) => (kit.src
        ? hold(car, kit).then(([img, sheet]) => whole(car, kit, i + 1, img, sheet, layers[id].stock))
        : picture(`img/${id}-kit${i + 1}.png`))
        .then((made) => { layers[id].kits[i + 1] = made; })
        .catch(missed(`${id} kit ${i + 1}`))))]));
    return dressing;
  }

  // A whole picture made ready. `map` takes a point measured on the factory picture to this one, for the
  // things only measured there: glass, lamp and seat.
  function dressed(car, spec, img, map) {
    const at = (p) => toCm(spec, map(p));
    const V = Object.assign(cut(spec.wheels, spec.ppc, img, car.blue, car.sealed), { x0: spec.x0, ground: spec.ground, ppc: spec.ppc, tyres: {}, wheels: {} });
    for (const axle of ['rear', 'front']) {
      const [u, v, r] = spec.wheels[axle].tyre, [x, y] = toCm(spec, [u, v]);
      V.tyres[axle] = { x, y, r: r / spec.ppc };
    }
    if (car.glass) V.glass = outline(spec, car.glass.map(map));
    if (car.seat) {
      const [x, top] = at(car.seat.at), tall = map([0, 1])[1] - map([0, 0])[1];
      V.seat = { x, top, head: (car.seat.head * tall) / spec.ppc, clip: (car.seat.clip || car.glass).map(at), glazed: !!car.seat.glazed };
    }
    // A red car has its lamps measured, both ends: its tail lamp is as red as its paint.
    if (car.sealed) {
      const middle = (points) => points.map(at).reduce(([a, b], [x, y]) => [a + x / points.length, b + y / points.length], [0, 0]);
      V.head = outline(spec, car.lamp.map(map));
      V.lamps = { lamp: middle(car.lamp), rear: middle(car.tail) };
    }
    if (car.blue || car.sealed) {
      // What has the paint's colour in it but is not paint: a lamp, the pipes' tinted steel and, on a blue
      // car, the glass with the sky in it.
      V.keep = new Path2D();
      if (car.blue) V.keep.addPath(V.glass);
      V.keep.addPath(outline(spec, car.sealed ? car.tail.map(map) : spec.lamp));
      for (const [u, v, r] of spec.metal || []) {
        const [x, y] = toCm(spec, [u, v]);
        V.keep.moveTo(x + r / spec.ppc, y);
        V.keep.arc(x, y, r / spec.ppc, 0, TAU);
      }
    }
    return V;
  }

  // Wheel layers put back where they were cut from: w their measurements, r the tyre's radius there.
  function home(spec, L, w, r) {
    const [x, y] = toCm(spec, [L.cx, L.cy]);
    return { L, w, x, y, wide: L.size / spec.ppc, rim: w.lip[1] / r };
  }
  const fromSheet = (spec, sheet, id) => Object.fromEntries(['rear', 'front'].map((axle) => {
    const a = spec.atlas[axle];
    return [axle, home(spec, Object.assign(sliced(sheet, a), { id }), a, a.r)];
  }));

  function factory(car, img, sheet) {
    const V = dressed(car, car, img, (p) => p);
    V.wheels = sheet ? fromSheet(car, sheet, 'stock') : Object.fromEntries(['rear', 'front'].map((axle) => {
      const w = car.wheels[axle];
      return [axle, home(car, Object.assign(cutWheel(img, w), { id: 'stock' }), w, w.tyre[2])];
    }));
    return V;
  }

  // A kit that is a whole picture. Where it wears the factory wheels, the sharper factory layers are
  // used, sized to its own tyres.
  function whole(car, kit, n, img, sheet, stock) {
    const [a, b, c, d] = kit.fit;
    const V = dressed(car, kit, img, ([u, v]) => [a * u + b, c * v + d]);
    V.wheels = sheet ? fromSheet(kit, sheet, 'kit' + n) : Object.fromEntries(['rear', 'front'].map((axle) => {
      const from = stock.wheels[axle], was = stock.tyres[axle], now = V.tyres[axle], scale = now.r / was.r;
      return [axle, Object.assign({}, from, { x: now.x + (from.x - was.x) * scale, y: now.y + (from.y - was.y) * scale, wide: from.wide * scale })];
    }));
    return V;
  }

  // Opens a whole picture's wheel arches and keeps what was behind the wheels. `bare` leaves that plain
  // dark, so that no paint caught at the edge of an arch stays its old colour after a respray. `sealed`
  // does the same in the shape the picture's own well has, which reaches down to its sills.
  function cut(wheels, ppc, img, bare, sealed) {
    // A pixel in from the paint, so its soft edge stays with the body.
    const openings = Object.values(wheels).map((w) => w.arch.map(([x, y]) => {
      const d = Math.hypot(x - w.tyre[0], y - w.tyre[1]) || 1;
      return [x - (x - w.tyre[0]) / d, y - (y - w.tyre[1]) / d];
    }));
    const body = canvas(img.width, img.height);
    const bx = body.getContext('2d');
    bx.drawImage(img, 0, 0);
    bx.globalCompositeOperation = 'destination-out';
    openings.forEach((p) => { trace(bx, p); bx.fill(); });

    // What shows through each arch once the wheel is lifted out. The tyre is taken out whole, and dark
    // goes in behind it down to just under the hub, so a lowered body shows its wheel well and never a
    // shadow of the tyre below the road.
    const wells = Object.values(wheels).map((w, i) => {
      const xs = openings[i].map((p) => p[0]), ys = openings[i].map((p) => p[1]);
      const u = Math.floor(Math.min(...xs)), v = Math.floor(Math.min(...ys));
      const c = canvas(Math.ceil(Math.max(...xs)) - u, Math.ceil(Math.max(...ys)) - v);
      const x = c.getContext('2d');
      x.translate(-u, -v);
      trace(x, openings[i]);
      x.clip();
      const [tx, ty, r] = w.tyre;
      if (!bare || sealed) x.drawImage(img, 0, 0);
      if (sealed) {
        x.globalCompositeOperation = 'source-atop';
        x.fillStyle = '#050506';
        x.fillRect(u, v, c.width, c.height);
      }
      x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.arc(tx, ty, r + 3.5, 0, TAU); x.fill();
      x.globalCompositeOperation = 'destination-over';
      x.fillStyle = '#050506';
      x.fillRect(u, v, c.width, ty + 18.5 * ppc - v);
      return { c, u, v };
    });
    return { body, wells };
  }

  // The layers of a wheel on a sheet: everything, what turns, what stands still on top, and where one
  // with a silver caliper has it.
  function sliced(sheet, a) {
    const [base, face, ring, mask] = (a.mask ? [0, 1, 2, 3] : [0, 1, 2]).map((i) => {
      const c = canvas(a.size, a.size);
      c.getContext('2d').drawImage(sheet, i * a.size, a.y, a.size, a.size, 0, 0, a.size, a.size);
      return c;
    });
    return { base, face, ring, mask, blur: smear(face), size: a.size, cx: a.at[0], cy: a.at[1] };
  }

  const between = (x, xs, ys) => {
    let i = 1;
    while (i < xs.length - 1 && x > xs[i]) i++;
    return ys[i - 1] + (ys[i] - ys[i - 1]) * clamp((x - xs[i - 1]) / (xs[i] - xs[i - 1]), 0, 1);
  };

  function cutWheel(img, w) {
    const [tx, ty, tr] = w.tyre;
    const cx = Math.round(w.hub[0]), cy = Math.round(w.hub[1]);
    const half = Math.ceil(tr + Math.hypot(tx - cx, ty - cy)) + 4, size = half * 2;
    const ox = cx - half, oy = cy - half;
    const circle = (x, px, py, r) => { x.moveTo(px + 0.5 + r, py + 0.5); x.arc(px + 0.5, py + 0.5, r, 0, TAU); };
    const crop = (shape) => {
      const c = canvas(size, size);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(-ox, -oy);
      x.beginPath();
      shape(x);
      x.clip('evenodd');
      x.drawImage(img, 0, 0);
      return c;
    };
    const tyre = (x) => circle(x, tx, ty, tr + 2.5);
    const base = crop(tyre);
    const ring = crop((x) => { tyre(x); circle(x, w.rim[0], w.rim[1], w.ring); });

    // How much of each pixel belongs to the part that turns. The spokes' centre slides from the hub to
    // the rim's own centre on the way out: the picture sees the wheel very slightly from the side.
    const centre = (r0) => {
      const f = clamp((r0 - 30) / 100, 0, 1);
      return [w.hub[0] + (w.rim[0] - w.hub[0]) * f, w.hub[1] + (w.rim[1] - w.hub[1]) * f];
    };
    const cover = new Float32Array(size * size);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const u = ox + i, v = oy + j;
        const r0 = Math.hypot(u - w.hub[0], v - w.hub[1]);
        const out = clamp(w.ring + 7 - Math.hypot(u - w.rim[0], v - w.rim[1]), 0, 1);
        if (!out) continue;
        const [gx, gy] = centre(r0);
        const r = Math.hypot(u - gx, v - gy), th = Math.atan2(v - gy, u - gx) / RAD;
        let c = clamp(HUB + 0.5 - r0, 0, 1);
        if (r > 30) {
          for (const [pair, side, dOuter, dInner] of w.spokes) {
            const a = pair + side * between(r, AT, OUTER) + dOuter, b = pair + side * between(r, AT, INNER) + dInner;
            const off = Math.abs((((th - (a + b) / 2) % 360) + 540) % 360 - 180);
            c = Math.max(c, clamp((Math.abs(a - b) / 2 - off) * RAD * r + 1.6, 0, 1));
          }
        }
        cover[j * size + i] = c * out;
      }
    }

    const bx = base.getContext('2d');
    const still = bx.getImageData(0, 0, size, size);
    const src = new Uint8ClampedArray(still.data);
    const face = canvas(size, size);
    const turning = new ImageData(new Uint8ClampedArray(src), size, size);
    for (let p = 0; p < cover.length; p++) turning.data[p * 4 + 3] = src[p * 4 + 3] * cover[p];
    face.getContext('2d').putImageData(turning, 0, 0);

    // Behind a spoke there is brake disc, caliper or barrel. Each side of it is mirrored in along the
    // circle, which keeps the disc's drilling looking like drilling where a plain blend would streak it.
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const p = j * size + i;
        if (cover[p] <= 0.02) continue;
        const u = ox + i, v = oy + j;
        const r0 = Math.hypot(u - w.hub[0], v - w.hub[1]);
        if (r0 <= HUB) { still.data.set([12, 13, 16], p * 4); continue; }
        const [gx, gy] = centre(r0);
        const r = Math.hypot(u - gx, v - gy), th = Math.atan2(v - gy, u - gx);
        const sides = [-1, 1].map((dir) => {
          const at = (n) => {
            const t = th + (dir * n) / r;
            return (Math.round(gy + r * Math.sin(t)) - oy) * size + Math.round(gx + r * Math.cos(t)) - ox;
          };
          const clear = (q) => q >= 0 && q < cover.length && !cover[q];
          for (let n = 1; n < 70; n++) {
            if (!clear(at(n))) continue;
            const mirrored = [2 * n, n + 2, n].map(at).find(clear);
            return { q: mirrored, n };
          }
          return null;
        }).filter(Boolean);
        if (!sides.length) continue;
        const [a, b = sides[0]] = sides;
        const t = clamp((a.n / (a.n + b.n) - 0.35) / 0.3, 0, 1);
        for (let c = 0; c < 3; c++) still.data[p * 4 + c] = src[a.q * 4 + c] * (1 - t) + src[b.q * 4 + c] * t;
      }
    }
    bx.putImageData(still, 0, 0);
    return { base, face, ring, blur: smear(face), size, cx, cy };
  }

  // The turning part at speed: laid over itself through a few degrees.
  function smear(face) {
    const c = canvas(face.width, face.height);
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.globalAlpha = 0.14;
    for (let i = 0; i < 16; i++) { x.rotate(0.09); x.drawImage(face, -c.width / 2, -c.height / 2); }
    return c;
  }

  // ---------- respray ----------
  /*
   * Repaints the orange pixels of an ImageData, or with `swap` the blue ones, read with red and blue
   * changed over so one set of sums serves both. Each is read as so much body colour plus so much
   * reflected white, and built again from the new colour with the same amounts, so every crease and
   * reflection in the picture survives. `paint` is a hex colour, an [r, g, b] or null to leave the colour
   * alone; `vinyl` is a second ImageData giving another colour where it is not clear. `vivid` takes only
   * strong colour, for a caliper among dark spokes. `pink` takes the pale, purplish glints a red car has too.
   */
  function respray(image, base, paint, finish, vinyl, swap, vivid, pink) {
    const px = image.data, over = vinyl && vinyl.data;
    const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const solid = !paint ? null : Array.isArray(paint) ? paint : rgb(paint);
    const ir = swap ? 2 : 0, ref = swap ? [base[2], base[1], base[0]] : base;
    let seed = 9;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const r = px[i + ir], g = px[i + 1], b = px[i + 2 - ir];
      const mn = Math.min(g, b);
      if (r < g || r < b || r < 18 || (vivid && (r < 70 || r - b < 40))) continue;
      const hue = (60 * (g - b)) / (r - mn || 1);
      // Glints on orange paint run into yellow, so those count too. A red car's glints go the other way,
      // into pink, and the gold steel of its exhaust has to stay as it is.
      const from = pink ? -18 : -6, to = pink ? 14 : 66;
      if (hue < from || hue > to) continue;
      const orange = clamp(((r - mn) / r - (pink ? 0.06 : 0.16)) / 0.2, 0, 1) * clamp((to - hue) / (pink ? 5 : 10), 0, 1) * clamp((r - 18) / 25, 0, 1);
      const a = over ? over[i + 3] / 255 : 0;
      if (!orange || (!solid && !a)) continue;

      let R, Gn, B, amount = orange;
      if (solid) {
        [R, Gn, B] = solid;
        if (a) { R += (over[i] - R) * a; Gn += (over[i + 1] - Gn) * a; B += (over[i + 2] - B) * a; }
      } else {
        R = over[i]; Gn = over[i + 1]; B = over[i + 2];
        amount *= a;
      }
      let k = Math.max(0, r - b) / (ref[0] - ref[2]);
      // White light on the paint: what is left of the far channel, and green above what the paint alone has.
      let w = Math.max(0, b - k * ref[2]) + 0.55 * Math.max(0, g - (k * ref[1] + (1 - k) * b));
      const light = (0.3 * R + 0.59 * Gn + 0.11 * B) / 255;
      let cr, cg, cb;
      if (finish === 'chrome') {
        const v = clamp(k + w / 110, 0, 1.6), m = 26 + v * v * 150;
        cr = m * (0.55 + R / 560); cg = m * (0.55 + Gn / 560); cb = m * (0.57 + B / 560);
      } else {
        if (finish === 'matte') { k = 0.8 + (k - 0.8) * 0.6; w *= 0.3; }
        let body = Math.pow(k, 1 - 0.45 * light);
        // A blue car's second tone stays a plain darker shade of the new paint, light colours included.
        if (swap) body = k + (body - k) * clamp((k - 0.35) / 0.3, 0, 1);
        if (finish === 'metallic') {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          body *= 1 + (((seed >> 16) & 255) / 255 - 0.5) * 0.24;
          w = w * 1.15 + 5;
        }
        // Dark paint would swallow the shape: give the lit panels a sheen.
        const sheen = finish === 'matte' ? 0 : (1 - light) * 70 * Math.pow(Math.max(0, k - 0.55), 1.5);
        cr = R * body + sheen + w; cg = Gn * body + sheen + w; cb = B * body + sheen * 1.08 + w;
        if (finish === 'pearl') {
          const m = clamp(w / 90 + Math.max(0, k - 0.85) * 2.2, 0, 1) * 0.6;
          const to = light > 0.6 ? [110, 190, 255] : [190, 60, 255];
          cr += (to[0] - cr) * m; cg += (to[1] - cg) * m; cb += (to[2] - cb) * m;
        }
      }
      px[i] += (cr - px[i]) * amount;
      px[i + 1] += (cg - px[i + 1]) * amount;
      px[i + 2] += (cb - px[i + 2]) * amount;
    }
  }

  // How light a silver caliper is where it is neither lit nor shaded.
  const SILVER = 150;
  // A silver caliper takes a colour by how light each pixel is, so its bolts and its shading stay.
  function tint(layer, mask, hex) {
    const { c, x, image } = editable(layer);
    const cover = editable(mask).image.data, px = image.data;
    const n = parseInt(hex.slice(1), 16), paint = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    for (let i = 0; i < px.length; i += 4) {
      const t = cover[i + 3] / 255;
      if (!t || !px[i + 3]) continue;
      const light = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) / 256 / SILVER;
      for (let k = 0; k < 3; k++) {
        const v = light <= 1 ? paint[k] * light : paint[k] + (255 - paint[k]) * Math.min(1, (light - 1) * 0.8);
        px[i + k] += (v - px[i + k]) * t;
      }
    }
    x.putImageData(image, 0, 0);
    return c;
  }

  // ---------- drawing ----------
  const ready = (geo) => !!(geo.photo && layers[geo.photo]);
  // The picture a look is drawn from: the car's own, or a whole-picture kit's once that has arrived.
  function variant(geo, look) {
    const L = layers[geo.photo], kit = look && look.photoKit ? L.kits[look.photoKit] : null;
    return kit && kit.body ? kit : L.stock;
  }
  const toCm = (car, [u, v]) => [(u - car.x0) / car.ppc, (car.ground - v) / car.ppc];
  const outline = (car, points) => {
    const p = new Path2D();
    points.map((q) => toCm(car, q)).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  };

  const kits = (carId) => (CARS[carId] && CARS[carId].kits) || [];
  const fitted = (geo, look) => (look.photoKit ? kits(geo.photo)[look.photoKit - 1] : undefined);
  // What the parts picked one by one add up to, or null with a whole kit on or none.
  const loose = (geo, look) => (geo.photo && !look.photoKit ? G.BODY.reach(geo.photo, CARS[geo.photo], look, geo.L) : null);
  const frame = (geo, slot, kit) => G.BODY.frame(geo.photo, CARS[geo.photo], slot, kit);
  // How far a look's kit or parts stick out behind the tail, and past the nose, in cm.
  const overhang = (geo, look) => {
    const kit = fitted(geo, look), parts = loose(geo, look);
    if (parts) return parts.back;
    if (!kit) return 0;
    return kit.src ? kit.x0 / kit.ppc : Math.max(0, (CARS[geo.photo].x0 - kit.u) / CARS[geo.photo].ppc);
  };
  const nose = (geo, look) => {
    const kit = fitted(geo, look), parts = loose(geo, look);
    if (parts) return parts.front;
    if (!kit || !kit.src || !ready(geo)) return 0;
    const V = variant(geo, look);
    return Math.max(0, (V.body.width - V.x0) / V.ppc - geo.L);
  };
  // How far the body drops, in cm. A low splitter limits it, or a kit car would sit through the road.
  const sag = (geo, look) => {
    const kit = fitted(geo, look), parts = loose(geo, look);
    const clear = kit ? kit.clear : parts ? clamp(parts.clear, 1, 10) : 10;
    return (Math.min(look.drop, 9) * (clear - 1)) / 9;
  };

  // The body into the renderer's sprite: k canvas pixels per cm, the road `top` cm below its upper edge.
  function paintBody(ctx, geo, s, look, k, padX, top) {
    const car = CARS[geo.photo], V = variant(geo, look), R = G.RENDER;
    // Where a picture whose corner is at u, v of the car's picture lands on the sprite, at its size.
    const place = (img, u, v) => {
      const w = Math.round((img.width * k) / V.ppc), h = Math.round((img.height * k) / V.ppc);
      return {
        src: w < img.width ? shrink(img, w, h) : img,
        x: Math.round((padX + (u - V.x0) / V.ppc) * k), y: Math.round((top + (v - V.ground) / V.ppc) * k), w, h,
      };
    };
    const draw = (c, p) => c.drawImage(p.src, p.x, p.y, p.w, p.h);
    const body = place(V.body, 0, 0);
    const kit = fitted(geo, look), over = kit && !kit.src && layers[geo.photo].kits[look.photoKit];
    const layer = over && place(over, kit.u, kit.v);
    const car2canvas = (c) => c.setTransform(k, 0, 0, -k, padX * k, top * k);
    const scratch = () => {
      const c = canvas(ctx.canvas.width, ctx.canvas.height);
      return c.getContext('2d', { willReadFrequently: true });
    };

    // The picture as chosen, still in its factory colours: the body, any kit over it, and whatever single
    // parts and materials were picked.
    const art = scratch();
    draw(art, body);
    const steel = G.BODY.fit(art, { carId: geo.photo, car, V, look, frame: { k, padX, top }, overlay: layer && (() => draw(art, layer)) });

    // Factory paint in gloss is the picture itself; another finish on it works from the picture's own colour.
    const own = look.paint.toLowerCase() === car.paint;
    const target = !own ? look.paint : look.finish === 'gloss' ? null : car.base;
    if (!target && !look.decal) ctx.drawImage(art.canvas, 0, 0);
    else {
      let vinyl = null;
      if (look.decal) {
        const v = scratch();
        car2canvas(v);
        R.decal(v, geo, s, look);
        vinyl = v.getImageData(0, 0, v.canvas.width, v.canvas.height);
      }
      const work = scratch();
      work.drawImage(art.canvas, 0, 0);
      const image = work.getImageData(0, 0, work.canvas.width, work.canvas.height);
      respray(image, car.base, target, look.finish, vinyl, car.blue, false, car.sealed);
      work.putImageData(image, 0, 0);
      ctx.drawImage(work.canvas, 0, 0);

      // The Aventador's tail lamp has red in it that is not paint; a blue car keeps more than that.
      ctx.save();
      car2canvas(ctx);
      ctx.clip(V.keep || new Path2D(geo.tail));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(art.canvas, 0, 0);
      ctx.restore();
      // So does the brass a kit's rear end may bring, and bare exhaust steel.
      const brass = kits(geo.photo)[(look.photoKit || G.BODY.shown(geo.photo, 'rear', look)) - 1];
      if (brass && brass.keep) {
        ctx.save();
        ctx.beginPath();
        for (const [u, v, r] of brass.keep) {
          const x = (padX + (u - car.x0) / car.ppc) * k, y = (top + (v - car.ground) / car.ppc) * k;
          ctx.moveTo(x + (r / car.ppc) * k, y);
          ctx.arc(x, y, (r / car.ppc) * k, 0, TAU);
        }
        ctx.clip();
        ctx.drawImage(art.canvas, 0, 0);
        ctx.restore();
      }
      for (const tip of steel) ctx.drawImage(tip.layer, tip.x, tip.y);
    }

    ctx.save();
    car2canvas(ctx);
    ctx.globalCompositeOperation = 'source-atop';
    if (look.nitrous) {
      const [bx, by] = car.bottle;
      ctx.fillStyle = '#1b5fd0'; ctx.fillRect(bx, by, 17, 8);
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(bx + 1, by + 5.6, 15, 1.2);
      ctx.fillStyle = '#c9d2e0'; ctx.fillRect(bx + 17, by + 2.4, 4, 3.2);
    }
    if (look.tint) {
      ctx.fillStyle = `rgba(3,5,11,${[0, 0.45, 0.82][look.tint]})`;
      for (const p of V.glass ? [V.glass] : geo.glass.map((d) => new Path2D(d))) ctx.fill(p);
    }
    if (look.xenon) {
      const [lx, ly] = V.lamps ? V.lamps.lamp : geo.lamp;
      ctx.clip(V.head || new Path2D(geo.head));
      ctx.fillStyle = R.radial(ctx, lx, ly, 0, 24, [[0, R.tone(look.xenon, 0.3, 0.9)], [1, R.tone(look.xenon, 0, 0.25)]]);
      ctx.fillRect(lx - 30, ly - 20, 60, 40);
    }
    ctx.restore();
  }

  function wells(ctx, geo, look, X, Y, sc) {
    const V = variant(geo, look);
    for (const { c, u, v } of V.wells) {
      const [x, y] = toCm(V, [u, v]);
      ctx.drawImage(c, X(x), Y(y), (c.width / V.ppc) * sc, (c.height / V.ppc) * sc);
    }
  }

  // The wheels in the picture are the factory ones; any chosen wheel, colour or size is drawn by the renderer.
  const stockWheels = (geo, look) => look.factoryWheel && look.rim === geo.stockRim && look.rimSize === geo.stockSize;

  // Where an axle's tyre sits, in cm.
  const tyre = (geo, axle, look) => variant(geo, look).tyres[axle];

  // Which part each pixel of a factory wheel layer n pixels across is, four bytes a pixel in G.RIMS.PARTS
  // order. The layer that turns holds cap, bolts and spokes; of the two that stand still only the lip
  // can be painted.
  function factoryParts(w, L, turns, n) {
    const weights = new Uint8Array(n * n * 4), step = L.size / n, ox = L.cx - L.size / 2, oy = L.cy - L.size / 2;
    const soft = (v) => clamp(v / step + 0.5, 0, 1);
    for (let j = 0, p = 0; j < n; j++) {
      for (let i = 0; i < n; i++, p += 4) {
        const u = ox + (i + 0.5) * step - 0.5, v = oy + (j + 0.5) * step - 0.5, out = Math.hypot(u - w.rim[0], v - w.rim[1]);
        if (!turns) { weights[p + 1] = 255 * soft(out - w.lip[0]) * soft(w.lip[1] - out); continue; }
        const cap = soft(w.cap - Math.hypot(u - w.hub[0], v - w.hub[1]));
        const bolt = Math.max(...w.bolts.map(([x, y]) => soft(w.bolt - Math.hypot(u - x, v - y)))) * (1 - cap);
        const lip = soft(out - w.lip[0] - 3) * (1 - cap - bolt);
        weights[p] = 255 * Math.max(0, 1 - cap - bolt - lip);
        weights[p + 1] = 255 * lip;
        weights[p + 2] = 255 * bolt;
        weights[p + 3] = 255 * cap;
      }
    }
    return weights;
  }

  // A copy of a layer whose pixels can be read and written.
  function editable(layer) {
    const c = canvas(layer.width, layer.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(layer, 0, 0);
    return { c, x, image: x.getImageData(0, 0, c.width, c.height) };
  }

  // The factory wheel's layers [base, face, ring], at any one size, with its parts painted.
  function paintFactory(w, L, layers, paint) {
    if (!L.range) {
      L.range = G.RIMS.ranges(editable(L.face).image.data, factoryParts(w, L, true, L.size));
      L.range[1] = G.RIMS.ranges(editable(L.base).image.data, factoryParts(w, L, false, L.size))[1];
      L.weights = new Map();
    }
    const n = layers[0].width;
    if (!L.weights.has(n)) L.weights.set(n, [factoryParts(w, L, false, n), factoryParts(w, L, true, n)]);
    const [still, turning] = L.weights.get(n);
    return layers.map((layer, i) => {
      const { c, x, image } = editable(layer);
      G.RIMS.repaint(image.data, i === 1 ? turning : still, L.range, paint);
      x.putImageData(image, 0, 0);
      return c;
    });
  }

  // The picture's own wheel for one axle at k canvas pixels per cm, with where its hub sits, its size and
  // how much of the tyre's radius its rim takes. fresh: painted for this call alone and left out of the
  // sprite store.
  function wheel(geo, axle, look, k, fresh) {
    const car = CARS[geo.photo], { L, w, x, y, wide, rim } = variant(geo, look).wheels[axle], R = G.RENDER;
    const px = Math.max(8, Math.min(L.size, Math.round(wide * k)));
    const job = G.RIMS.key(look.rimPaint);
    const make = () => {
      const dyed = (layer) => {
        if (!look.caliperOwn) return layer;
        const { c, x: ctx, image } = editable(layer);
        respray(image, car.base, look.caliperOwn, 'gloss', null, car.blue, car.blue);
        ctx.putImageData(image, 0, 0);
        if (!w.keep) return c;
        const put = (shape) => {
          ctx.save();
          ctx.beginPath();
          shape();
          ctx.clip('evenodd');
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.drawImage(layer, 0, 0);
          ctx.restore();
        };
        const n = c.width, [inner, outer] = w.keep;
        put(() => ctx.arc(n / 2, n / 2, inner, 0, TAU));
        put(() => { ctx.rect(0, 0, n, n); ctx.arc(w.rim[0] - L.cx + n / 2, w.rim[1] - L.cy + n / 2, outer, 0, TAU); });
        return c;
      };
      // Painting after shrinking, so that a wheel the size of a thumbnail costs next to nothing. A caliper
      // that shows in front of the spokes is in the standing layer too.
      // A silver caliper is only in the standing layer, and has a mask to say where.
      const coloured = L.mask
        ? [look.caliperOwn ? tint(L.base, L.mask, look.caliperOwn) : L.base, L.face, L.ring]
        : [dyed(L.base), dyed(L.face), car.blue ? dyed(L.ring) : L.ring];
      let [base, face, ring] = coloured.map((layer) => shrink(layer, px, px));
      if (job) [base, face, ring] = paintFactory(w, L, [base, face, ring], look.rimPaint);
      return {
        base, face, rim: ring, blur: look.caliperOwn || job ? smear(face) : shrink(L.blur, px, px),
        shade: canvas(1, 1), size: px, px: px * px * 4,
      };
    };
    const set = fresh ? make() : R.remember(['pw', geo.photo, L.id, axle, look.caliperOwn, job, px].join(), make);
    return { set, x, y, size: wide, rim };
  }

  // The driver's place, in car cm with y up, or null for a picture that has none.
  const seat = (geo, look) => variant(geo, look).seat || null;

  const ppc = (geo, look) => variant(geo, look).ppc;
  // Where the lamps are, in cm: a kit that sits lower or higher takes them with it.
  const lamps = (geo, look) => (ready(geo) && variant(geo, look).lamps) || geo;
  const intake = (geo) => outline(CARS[geo.photo], CARS[geo.photo].intake);

  // The exhaust mouths drawn in a kit's own picture or a cut-out exhaust, in cm, or null where the
  // renderer draws the pipes.
  function mouths(geo, look) {
    if (!geo.photo) return null;
    const kit = fitted(geo, look), own = kit && kit.mouths;
    const from = own ? kit : CARS[geo.photo], at = own || G.BODY.pipes(geo.photo, look);
    return at && at.map(([u, v, r]) => {
      const [x, y] = toCm(from, [u, v]);
      return { x, y, r: r / from.ppc, dx: -1, dy: 0 };
    });
  }

  G.PHOTO = { load, loadKits, ready, paintBody, wells, wheel, stockWheels, tyre, ppc, intake, mouths, kits, overhang, nose, sag, seat, lamps, frame, picture, shrink };
})(window.G = window.G || {});
