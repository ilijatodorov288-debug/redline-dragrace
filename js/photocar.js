/*
 * Cars drawn from a photo-real side view instead of the vector painter. A picture is used as supplied and
 * cut into layers when it loads: the body with its wheel arches open, what shows behind the wheels, and
 * for each wheel what turns (spokes and hub) apart from what does not (tyre, brake, rim ring). A body kit
 * is either a transparent overlay laid on that body, or the kit's set of parts, with wheels of its own
 * where it has them. Parts and their materials are fitted by G.BODY.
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
      x0: 30, ground: 683, ppc: 4.761, // the tail, the road, and pixels per cm of the picture
      paint: '#0f8cfb',
      base: [0, 143, 253], // the light blue of its two tones; the navy follows as a darker shade of any paint
      blue: true,
      wheels: {
        rear: { tyre: [424.4, 494.8, 188.2], arch: [[619, 490], [619, 507], [617, 524], [613, 540], [608, 557], [601, 573], [594, 588], [584, 602], [574, 616], [562, 629], [550, 640], [536, 651], [522, 660], [506, 668], [490, 674], [474, 680], [457, 683], [440, 686], [423, 686], [406, 686], [389, 683], [372, 680], [356, 674], [340, 668], [325, 660], [310, 651], [297, 640], [284, 629], [272, 616], [262, 602], [253, 588], [245, 573], [238, 557], [233, 540], [229, 524], [227, 507], [227, 490], [230, 473], [233, 456], [238, 440], [244, 424], [251, 409], [259, 395], [268, 381], [278, 368], [289, 356], [301, 344], [315, 334], [328, 326], [343, 318], [358, 312], [374, 307], [390, 303], [407, 301], [423, 300], [440, 301], [456, 303], [472, 307], [488, 312], [503, 318], [518, 326], [532, 334], [545, 344], [557, 356], [568, 368], [579, 381], [588, 394], [596, 409], [603, 424], [609, 440], [613, 456], [618, 472]] },
        front: { tyre: [1758.9, 500.2, 182.8], arch: [[1948, 496], [1947, 513], [1945, 529], [1941, 545], [1936, 561], [1930, 576], [1922, 591], [1913, 605], [1903, 618], [1892, 630], [1880, 641], [1866, 652], [1852, 660], [1838, 668], [1823, 674], [1807, 679], [1791, 683], [1774, 685], [1758, 686], [1741, 685], [1725, 683], [1709, 679], [1693, 674], [1678, 668], [1663, 660], [1649, 652], [1636, 641], [1624, 630], [1612, 618], [1602, 605], [1594, 591], [1586, 576], [1580, 561], [1575, 545], [1568, 530], [1565, 513], [1565, 496], [1567, 480], [1571, 463], [1576, 447], [1582, 432], [1589, 418], [1598, 404], [1608, 391], [1618, 379], [1629, 367], [1641, 357], [1653, 347], [1667, 338], [1681, 331], [1695, 325], [1711, 320], [1726, 317], [1742, 315], [1758, 314], [1774, 315], [1789, 317], [1805, 320], [1820, 325], [1835, 331], [1849, 338], [1862, 347], [1875, 357], [1886, 367], [1897, 379], [1907, 392], [1915, 405], [1923, 419], [1930, 434], [1936, 448], [1941, 464], [1946, 480]] },
      },
      // Its wheels were taken apart beforehand: a sheet of base, turning face and rim for each.
      atlas: {
        src: 'img/chiron-wheels.webp',
        rear: { y: 0, size: 404, at: [424.4, 494.8], r: 188.2, hub: [426.8, 494.2], rim: [423.9, 494.3], cap: 21, bolts: [[425.8, 527.2], [394, 499.8], [410.8, 465.8], [444.4, 466.2], [459.4, 499.2]], bolt: 6, lip: [143, 150] },
        front: { y: 404, size: 386, at: [1758.9, 500.2], r: 182.8, hub: [1759.3, 500.2], rim: [1758.9, 500.7], cap: 20, bolts: [[1758.9, 532.8], [1728.3, 506.2], [1741.9, 473.2], [1775.9, 472.8], [1789.9, 506.8]], bolt: 6, lip: [137, 143.5] },
      },
      // The side glass, round the mirror: tint goes here, a respray stays out, and the driver shows in it.
      glass: [[666, 233], [672, 222], [683, 212], [697, 202], [715, 191], [738, 180], [765, 168], [795, 158], [820, 151], [850, 143], [880, 137], [910, 131], [950, 126], [990, 123], [1030, 121], [1075, 120], [1120, 122], [1160, 124], [1200, 129], [1240, 137], [1270, 145], [1300, 154], [1340, 170], [1380, 186], [1420, 205], [1440, 215], [1428, 224], [1410, 213], [1390, 207], [1375, 208], [1355, 215], [1340, 228], [1333, 248], [1330, 253], [1200, 253], [1000, 253], [900, 252], [800, 247], [740, 243], [700, 240], [672, 237]],
      lamp: [[1916, 337], [1925, 335], [1945, 337], [1970, 342], [2000, 349], [2030, 355], [2050, 362], [2070, 372], [2085, 384], [2095, 398], [2101, 408], [2098, 413], [2070, 410], [2040, 405], [2010, 398], [1990, 390], [1970, 381], [1950, 368], [1930, 354], [1918, 344]],
      intake: [[2040, 545], [2048, 495], [2066, 478], [2103, 480], [2105, 540]],
      bottle: [153, 92],
      seat: { at: [1085, 142], head: 100, glazed: true },
      mouths: [[50, 527, 14], [70, 535, 14]], // its own two tail pipes, [u, v, r]
      // A kit is its parts (js/bodydata.js), and where it has wheels of its own, their sheet.
      kits: [
        { name: 'JDM', price: 15000 },
        { name: 'Race', price: 18000 },
        { name: 'Widebody', price: 22000, atlas: {
          src: 'img/chiron-kit3-wheels.webp',
          rear: { y: 0, size: 154, at: [174, 174], r: 72.5, hub: [174, 174], rim: [174, 174], cap: 8, bolts: five([174, 174], 13, 90), bolt: 2.5, lip: [44, 57] },
          front: { y: 154, size: 152, at: [683, 175], r: 71.5, hub: [683, 175], rim: [683, 175], cap: 8, bolts: five([683, 175], 13, 90), bolt: 2.5, lip: [44, 57] },
        } },
        { name: 'OEM+', price: 5000 },
        { name: 'Drag', price: 12000, atlas: {
          src: 'img/chiron-kit5-wheels.webp',
          rear: { y: 0, size: 166, at: [249, 187], r: 78.5, hub: [249, 187], rim: [249, 187], cap: 7, bolts: five([249, 187], 11, 90), bolt: 2, lip: [34, 37] },
          front: { y: 166, size: 140, at: [702, 200], r: 65.8, hub: [702, 200], rim: [702, 200], cap: 7, bolts: five([702, 200], 11, 90), bolt: 2, lip: [40, 46] },
        } },
        { name: 'Street', price: 7500 },
      ],
    },
    f458: {
      src: 'img/f458.webp',
      x0: 41, ground: 701, ppc: 4.897, // the tail, the road, and pixels per cm of the picture
      paint: '#e01010',
      base: [213, 3, 9], // its body red in open light
      sealed: true,
      wheels: {
        rear: { tyre: [383.6, 506, 194.5], arch: [[590, 506], [589, 524], [586, 542], [574, 557], [569, 574], [563, 589], [555, 605], [545, 619], [535, 633], [523, 646], [511, 657], [497, 668], [482, 677], [467, 685], [451, 692], [435, 697], [418, 700], [401, 703], [384, 704], [366, 703], [349, 700], [332, 697], [316, 692], [300, 685], [285, 677], [270, 668], [257, 657], [244, 646], [232, 633], [222, 619], [213, 605], [205, 589], [198, 574], [193, 557], [190, 540], [187, 523], [187, 506], [187, 489], [190, 472], [193, 455], [198, 438], [204, 422], [211, 406], [219, 391], [230, 377], [240, 363], [253, 350], [266, 338], [281, 328], [296, 319], [313, 311], [330, 306], [347, 301], [365, 298], [384, 298], [402, 298], [420, 301], [437, 305], [455, 311], [471, 318], [487, 327], [502, 337], [516, 349], [529, 361], [541, 374], [551, 389], [561, 404], [568, 420], [575, 436], [581, 453], [585, 470], [588, 488]] },
        front: { tyre: [1691.6, 507.9, 193.5], arch: [[1885, 508], [1885, 525], [1885, 542], [1881, 559], [1876, 575], [1870, 591], [1862, 606], [1853, 621], [1842, 634], [1831, 647], [1818, 658], [1804, 669], [1790, 678], [1775, 686], [1759, 693], [1742, 698], [1726, 701], [1709, 704], [1692, 704], [1674, 704], [1657, 701], [1641, 698], [1624, 693], [1609, 686], [1593, 678], [1579, 669], [1565, 658], [1553, 647], [1541, 634], [1531, 621], [1521, 606], [1514, 591], [1507, 575], [1502, 559], [1498, 542], [1496, 525], [1497, 508], [1497, 491], [1500, 474], [1503, 457], [1508, 441], [1514, 425], [1521, 410], [1530, 395], [1540, 381], [1551, 367], [1563, 355], [1576, 343], [1591, 333], [1606, 324], [1622, 317], [1639, 311], [1656, 307], [1674, 305], [1692, 304], [1709, 306], [1727, 308], [1744, 312], [1761, 319], [1777, 326], [1792, 335], [1806, 345], [1819, 356], [1831, 369], [1842, 382], [1851, 396], [1860, 411], [1867, 426], [1873, 442], [1878, 458], [1882, 474], [1884, 491]] },
      },
      atlas: {
        src: 'img/f458-wheels.webp',
        rear: { y: 0, size: 408, at: [383.6, 506], r: 194.5, hub: [383.6, 506], rim: [383.6, 506], cap: 22, bolts: [[380, 465], [347, 489], [411, 489], [358, 531], [400, 531]], bolt: 9, lip: [142, 156], level: 166, mask: true },
        front: { y: 408, size: 406, at: [1691.6, 507.9], r: 193.5, hub: [1691.6, 507.9], rim: [1691.6, 507.9], cap: 22, bolts: [[1690, 468], [1659, 488], [1722, 488], [1670, 531], [1712, 531]], bolt: 9, lip: [140, 154], level: 174, mask: true },
      },
      glass: [[575, 184], [600, 171], [650, 155], [700, 140], [750, 127], [800, 117], [850, 109], [900, 103], [950, 100], [1000, 99], [1050, 99], [1100, 101], [1150, 108], [1200, 121], [1230, 139], [1275, 170], [1325, 207], [1360, 234], [1375, 245], [1335, 224], [1310, 219], [1290, 221], [1272, 228], [1260, 240], [1258, 262], [1266, 274], [1200, 274], [1100, 267], [1000, 257], [900, 243], [800, 229], [700, 212], [650, 201], [600, 190]],
      lamp: [[1849, 330], [1864, 333], [1920, 345], [1960, 354], [1980, 360], [2000, 369], [2020, 380], [2040, 396], [2055, 415], [2040, 414], [2000, 410], [1960, 406], [1920, 401], [1910, 399], [1900, 388], [1880, 364], [1864, 344], [1850, 331]],
      tail: [[88, 258], [100, 254], [130, 253], [170, 256], [200, 260], [230, 266], [244, 272], [225, 285], [200, 300], [170, 302], [130, 301], [100, 299], [88, 296], [82, 285], [82, 268]],
      intake: [[1930, 565], [1978, 490], [2045, 497], [2100, 482], [2085, 570], [2025, 580], [1995, 592]],
      bottle: [152, 101],
      seat: { at: [1040, 118], head: 100, glazed: true },
      mouths: [[63, 512, 21]],
      kits: [
        { name: 'JDM', price: 15000 },
        { name: 'Race', price: 18000, atlas: {
          src: 'img/f458-kit2-wheels.webp',
          rear: { y: 0, size: 384, at: [398.3, 510.5], r: 185.5, hub: [398.3, 510.5], rim: [395, 510], cap: 21, bolts: [[398.3, 480.5], [424.3, 495.5], [424.3, 525.5], [398.3, 540.5], [372.3, 525.5], [372.3, 495.5]], bolt: 6, lip: [124, 139], mask: true },
          front: { y: 384, size: 374, at: [1606.3, 514.3], r: 173, hub: [1606.3, 514.3], rim: [1608, 514.3], cap: 20, bolts: [[1606.3, 485.3], [1631.4, 499.8], [1631.4, 528.8], [1606.3, 543.3], [1581.2, 528.8], [1581.2, 499.8]], bolt: 6, lip: [122, 137], mask: true },
        } },
        { name: 'Widebody', price: 22000, atlas: {
          src: 'img/f458-kit3-wheels.webp',
          rear: { y: 0, size: 378, at: [396.7, 419.1], r: 182, hub: [396.7, 419.1], rim: [395.5, 415], cap: 17, bolts: [[396.7, 391.6], [422.9, 410.6], [412.9, 441.3], [380.5, 441.3], [370.5, 410.6]], bolt: 9.5, lip: [117, 143], mask: true },
          front: { y: 378, size: 380, at: [1538.8, 419.8], r: 180, hub: [1538.8, 419.8], rim: [1542, 421], cap: 17, bolts: [[1538.8, 392.3], [1565, 411.3], [1555, 442], [1522.6, 442], [1512.6, 411.3]], bolt: 9.5, lip: [116, 140], mask: true },
        } },
        { name: 'Drag', price: 12000, atlas: {
          src: 'img/f458-kit4-wheels.webp',
          rear: { y: 0, size: 422, at: [906, 408.8], r: 183, hub: [906, 408.8], rim: [905, 410.5], cap: 16, bolts: [[906, 334.8], [925.2, 337.3], [943, 344.7], [958.3, 356.5], [970.1, 371.8], [977.5, 389.6], [980, 408.8], [977.5, 428], [970.1, 445.8], [958.3, 461.1], [943, 472.9], [925.2, 480.3], [906, 482.8], [886.8, 480.3], [869, 472.9], [853.7, 461.1], [841.9, 445.8], [834.5, 428], [832, 408.8], [834.5, 389.6], [841.9, 371.8], [853.7, 356.5], [869, 344.7], [886.8, 337.3]], bolt: 4.5, lip: [66, 82], mask: true },
          front: { y: 422, size: 322, at: [2110.7, 424.5], r: 153, hub: [2110.7, 424.5], rim: [2111.5, 426.5], cap: 16, bolts: [[2110.7, 399.5], [2134.5, 416.8], [2125.4, 444.7], [2096, 444.7], [2086.9, 416.8]], bolt: 8, lip: [90, 104], mask: true },
        } },
        { name: 'Street', price: 7500, atlas: {
          src: 'img/f458-kit5-wheels.webp',
          rear: { y: 0, size: 372, at: [328, 420.5], r: 169.5, hub: [328, 420.5], rim: [329, 418.5], cap: 19, bolts: [[328, 394.5], [352.7, 412.5], [343.3, 441.5], [312.7, 441.5], [303.3, 412.5]], bolt: 6.5, lip: [123, 139], mask: true },
          front: { y: 372, size: 366, at: [1534.5, 421.5], r: 167.5, hub: [1534.5, 421.5], rim: [1536, 422], cap: 19, bolts: [[1534.5, 395.5], [1559.2, 413.5], [1549.8, 442.5], [1519.2, 442.5], [1509.8, 413.5]], bolt: 6.5, lip: [121, 137], mask: true },
        } },
      ],
    },
    gt3: {
      src: 'img/gt3.webp', paintMask: 'img/gt3-paint.png',
      x0: 36, ground: 694, ppc: 4.658, // the tail, the road, and pixels per cm of the picture
      paint: '#f2f3f5',
      base: [236, 237, 239], // white: where its paint is comes from the mask beside the picture
      sealed: true,
      wheels: {
        rear: { tyre: [515.8, 510.3, 184.5], arch: [[706, 510], [706, 527], [703, 543], [697, 559], [692, 574], [686, 590], [678, 604], [669, 618], [659, 631], [648, 643], [636, 654], [623, 664], [610, 673], [595, 680], [580, 686], [564, 691], [548, 695], [532, 697], [516, 698], [499, 697], [483, 695], [467, 691], [452, 686], [437, 680], [422, 673], [408, 664], [395, 654], [383, 643], [372, 631], [362, 618], [353, 604], [346, 590], [340, 574], [335, 559], [319, 545], [317, 528], [316, 510], [319, 493], [322, 476], [326, 459], [332, 443], [338, 427], [346, 413], [356, 398], [366, 384], [377, 372], [390, 360], [403, 350], [418, 341], [433, 333], [449, 327], [465, 321], [482, 318], [499, 317], [516, 316], [533, 317], [549, 320], [566, 323], [582, 329], [597, 335], [612, 344], [626, 353], [639, 364], [651, 375], [661, 388], [671, 402], [679, 416], [686, 431], [692, 446], [697, 462], [701, 478], [705, 494]] },
        front: { tyre: [1696.9, 514.6, 180.5], arch: [[1885, 515], [1885, 531], [1883, 547], [1874, 562], [1869, 577], [1863, 592], [1856, 606], [1847, 620], [1837, 633], [1827, 644], [1815, 655], [1802, 665], [1789, 674], [1774, 681], [1760, 687], [1744, 692], [1729, 695], [1713, 697], [1697, 698], [1681, 697], [1665, 695], [1649, 692], [1634, 687], [1619, 681], [1605, 674], [1592, 665], [1579, 655], [1567, 644], [1556, 633], [1547, 620], [1538, 606], [1531, 592], [1524, 577], [1520, 562], [1506, 548], [1504, 531], [1503, 515], [1506, 498], [1508, 481], [1513, 465], [1518, 450], [1525, 435], [1533, 420], [1542, 406], [1552, 393], [1563, 381], [1575, 369], [1588, 360], [1602, 351], [1617, 343], [1632, 337], [1648, 333], [1664, 329], [1681, 327], [1697, 327], [1713, 328], [1729, 330], [1745, 333], [1761, 338], [1776, 345], [1790, 353], [1804, 361], [1817, 371], [1829, 382], [1839, 395], [1849, 408], [1858, 422], [1865, 436], [1872, 451], [1877, 466], [1881, 482], [1884, 498]] },
      },
      atlas: {
        src: 'img/gt3-wheels.webp',
        rear: { y: 0, size: 378, at: [515.8, 510.3], r: 184.5, hub: [515.8, 510.3], rim: [515.8, 510.3], cap: 29, bolts: five([515.8, 510.3], 40, -90), bolt: 3, lip: [136, 150], level: 183, mask: true },
        front: { y: 378, size: 372, at: [1696.9, 514.6], r: 180.5, hub: [1696.9, 514.6], rim: [1696.9, 514.6], cap: 29, bolts: five([1696.9, 514.6], 40, -90), bolt: 3, lip: [133, 147], level: 187, mask: true },
      },
      glass: [[561, 197], [575, 185], [605, 170], [650, 152], [700, 137], [750, 126], [800, 118], [850, 110], [900, 105], [950, 101], [1000, 100], [1050, 101], [1090, 108], [1130, 120], [1170, 140], [1205, 160], [1240, 182], [1262, 200], [1240, 202], [1210, 210], [1192, 222], [1188, 250], [1100, 251], [1000, 250], [900, 248], [800, 249], [690, 242], [640, 237], [600, 230], [570, 210]],
      lamp: [[1828, 320], [1860, 324], [1900, 333], [1940, 341], [1980, 352], [2006, 361], [2020, 370], [2040, 388], [2053, 405], [2040, 406], [2000, 401], [1960, 395], [1932, 392], [1920, 386], [1900, 374], [1870, 350], [1840, 328]],
      tail: [[108, 291], [170, 296], [222, 306], [246, 314], [215, 333], [183, 350], [100, 350], [93, 343], [130, 329], [200, 329], [214, 318], [130, 318], [108, 303]],
      intake: [[1973, 592], [2018, 472], [2089, 481], [2020, 585]],
      bottle: [128, 97],
      seat: { at: [1000, 122], head: 100, glazed: true },
      mouths: [[48, 548, 16]],
      kits: [
        { name: 'OEM+', price: 5000 },
        { name: 'Street', price: 7500 },
        { name: 'JDM', price: 15000 },
        { name: 'Race', price: 18000 },
        { name: 'Widebody', price: 22000, atlas: {
          src: 'img/gt3-kit5-wheels.webp',
          rear: { y: 0, size: 378, at: [527.8, 508.8], r: 185.2, hub: [527.8, 508.8], rim: [527.8, 508.8], cap: 28, bolts: [[651.6, 532], [644.7, 555.7], [633.4, 577.6], [617.9, 596.9], [599, 612.8], [577.3, 624.7], [553.8, 632.1], [529.2, 634.8], [504.6, 632.6], [480.9, 625.7], [459, 614.4], [439.7, 598.9], [423.8, 580], [411.9, 558.3], [404.5, 534.8], [401.8, 510.2], [404, 485.6], [410.9, 461.9], [422.2, 440], [437.7, 420.7], [456.6, 404.8], [478.3, 392.9], [501.8, 385.5], [526.4, 382.8], [551, 385], [574.7, 391.9], [596.6, 403.2], [615.9, 418.7], [631.8, 437.6], [643.7, 459.3], [651.1, 482.8], [653.8, 507.4]], bolt: 3.5, lip: [134, 155], level: 190, mask: true },
          front: { y: 378, size: 366, at: [1707, 514.9], r: 179.1, hub: [1707, 514.9], rim: [1707, 514.9], cap: 28, bolts: [[1828.9, 537.7], [1822.1, 561.1], [1810.9, 582.6], [1795.7, 601.6], [1777.1, 617.2], [1755.7, 628.9], [1732.6, 636.2], [1708.4, 638.9], [1684.2, 636.8], [1660.8, 630], [1639.3, 618.8], [1620.3, 603.6], [1604.7, 585], [1593, 563.6], [1585.7, 540.5], [1583, 516.3], [1585.1, 492.1], [1591.9, 468.7], [1603.1, 447.2], [1618.3, 428.2], [1636.9, 412.6], [1658.3, 400.9], [1681.4, 393.6], [1705.6, 390.9], [1729.8, 393], [1753.2, 399.8], [1774.7, 411], [1793.7, 426.2], [1809.3, 444.8], [1821, 466.2], [1828.3, 489.3], [1831, 513.5]], bolt: 3.5, lip: [132, 153], level: 190, mask: true },
        } },
        { name: 'Drag', price: 12000, atlas: {
          src: 'img/gt3-kit6-wheels.webp',
          rear: { y: 0, size: 334, at: [877.7, 477], r: 164, hub: [877.7, 477], rim: [877.7, 477], cap: 19, bolts: [[953.7, 477], [951.1, 496.7], [943.5, 515], [931.4, 530.7], [915.7, 542.8], [897.4, 550.4], [877.7, 553], [858, 550.4], [839.7, 542.8], [824, 530.7], [811.9, 515], [804.3, 496.7], [801.7, 477], [804.3, 457.3], [811.9, 439], [824, 423.3], [839.7, 411.2], [858, 403.6], [877.7, 401], [897.4, 403.6], [915.7, 411.2], [931.4, 423.3], [943.5, 439], [951.1, 457.3]], bolt: 4.5, lip: [70, 83.5], level: 190, mask: true },
          front: { y: 334, size: 292, at: [1801.8, 498], r: 143, hub: [1801.8, 498], rim: [1801.8, 498], cap: 19, bolts: [[1801.8, 480], [1818.9, 492.4], [1812.4, 512.6], [1791.2, 512.6], [1784.7, 492.4]], bolt: 2, lip: [93, 104.5], level: 190, mask: true },
        } },
      ],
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
  const hold = (car) => Promise.all([picture(car.src), car.atlas && picture(car.atlas.src), car.paintMask && picture(car.paintMask)]);
  function load() {
    loading = loading || Promise.all(Object.entries(CARS).map(([id, car]) => hold(car)
      .then(([img, sheet, cover]) => { layers[id] = { stock: factory(car, img, sheet, cover), kits: {} }; })
      .catch(missed(id))));
    return loading;
  }

  // Where a kit comes as a transparent layer over the car's picture, rather than as parts.
  const overlaid = (kit) => !!kit && kit.u !== undefined;

  // Kits come after the cars, so that nothing waits on parts most cars are not wearing.
  function loadKits() {
    dressing = dressing || load().then(() => Promise.all([G.BODY.load(), ...Object.entries(CARS).flatMap(([id, car]) => (layers[id] ? car.kits || [] : [])
      .map((kit, i) => {
        const n = i + 1;
        const made = overlaid(kit) ? picture(`img/${id}-kit${n}.png`)
          : kit.atlas && picture(kit.atlas.src).then((sheet) => Object.assign({}, layers[id].stock, { wheels: kitWheels(kit, sheet, layers[id].stock, 'kit' + n) }));
        return made && made.then((got) => { layers[id].kits[n] = got; }).catch(missed(`${id} kit ${n}`));
      }))]));
    return dressing;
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
  // A kit's own wheels, on the car's hubs at the size of its tyres.
  const kitWheels = (kit, sheet, stock, id) => Object.fromEntries(['rear', 'front'].map((axle) => {
    const a = kit.atlas[axle], { x, y, r } = stock.tyres[axle];
    return [axle, { L: Object.assign(sliced(sheet, a), { id }), w: a, x, y, wide: (a.size / a.r) * r, rim: a.lip[1] / a.r }];
  }));

  // The car's picture made ready: its layers, and where its glass, lamps, seat and tyres are.
  function factory(car, img, sheet, cover) {
    const at = (p) => toCm(car, p);
    const V = Object.assign(cut(car.wheels, car.ppc, img, car.blue, car.sealed), { x0: car.x0, ground: car.ground, ppc: car.ppc, tyres: {}, cover });
    for (const axle of ['rear', 'front']) {
      const [u, v, r] = car.wheels[axle].tyre, [x, y] = at([u, v]);
      V.tyres[axle] = { x, y, r: r / car.ppc };
    }
    V.wheels = sheet ? fromSheet(car, sheet, 'stock') : Object.fromEntries(['rear', 'front'].map((axle) => {
      const w = car.wheels[axle];
      return [axle, home(car, Object.assign(cutWheel(img, w), { id: 'stock' }), w, w.tyre[2])];
    }));
    if (car.glass) V.glass = outline(car, car.glass);
    if (car.seat) {
      const [x, top] = at(car.seat.at);
      V.seat = { x, top, head: car.seat.head / car.ppc, clip: (car.seat.clip || car.glass).map(at), glazed: !!car.seat.glazed };
    }
    // A red car has its lamps measured, both ends: its tail lamp is as red as its paint.
    if (car.sealed) {
      const middle = (points) => points.map(at).reduce(([a, b], [x, y]) => [a + x / points.length, b + y / points.length], [0, 0]);
      V.head = outline(car, car.lamp);
      V.lamps = { lamp: middle(car.lamp), rear: middle(car.tail) };
    }
    if (car.blue || car.sealed) {
      // What has the paint's colour in it but is not paint: a lamp and, on a blue car, the glass with the
      // sky in it.
      V.keep = new Path2D();
      if (car.blue) V.keep.addPath(V.glass);
      V.keep.addPath(outline(car, car.sealed ? car.tail : car.lamp));
    }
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
      // Glints on orange paint run into yellow, so those count too. A red car's glints go mostly the other
      // way, into pink, and only a little past salmon.
      const from = pink ? -18 : -6, to = pink ? 30 : 66;
      if (hue < from || hue > to) continue;
      const orange = clamp(((r - mn) / r - (pink ? 0.06 : 0.16)) / 0.2, 0, 1) * clamp((to - hue) / (pink ? 6 : 10), 0, 1) * clamp((r - 18) / 25, 0, 1);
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

  // White paint has no colour to be found by, so a white car's pictures come with a mask of where the paint
  // is. `cover` is that mask's pixels on the same canvas as the image: red says how much of a pixel is paint.
  const WHITE = 215; // how light the white paint is where it is neither lit nor shaded
  function recoat(image, cover, paint, finish, vinyl) {
    const px = image.data, over = vinyl && vinyl.data;
    const n = paint ? parseInt(paint.slice(1), 16) : 0;
    let seed = 9;
    for (let i = 0; i < px.length; i += 4) {
      let amount = cover[i] / 255;
      if (!amount || !px[i + 3]) continue;
      const a = over ? over[i + 3] / 255 : 0;
      let R = (n >> 16) & 255, Gn = (n >> 8) & 255, B = n & 255;
      if (!paint) {
        if (!a) continue;
        R = over[i]; Gn = over[i + 1]; B = over[i + 2];
        amount *= a;
      } else if (a) { R += (over[i] - R) * a; Gn += (over[i + 1] - Gn) * a; B += (over[i + 2] - B) * a; }
      const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
      const light = (0.3 * R + 0.59 * Gn + 0.11 * B) / 255;
      let k = Math.min(1, lum / WHITE), glint = clamp((lum - 222) / 33, 0, 1);
      let cr, cg, cb;
      if (finish === 'chrome') {
        // Chrome needs far more contrast than white paint has: the shading is stretched.
        const v = clamp((lum - 120) / 100, 0, 1.5), m = 30 + v * v * 140;
        cr = m * (0.55 + R / 560); cg = m * (0.55 + Gn / 560); cb = m * (0.57 + B / 560);
      } else {
        if (finish === 'matte') { k = 0.8 + (k - 0.8) * 0.6; glint *= 0.2; }
        if (finish === 'metallic') {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          k *= 1 + (((seed >> 16) & 255) / 255 - 0.5) * 0.24;
          glint = clamp((lum - 210) / 40, 0, 1);
        }
        // Dark paint keeps softer reflections, or black would turn grey along every lit panel.
        const shine = glint * 0.75 * (0.55 + 0.45 * light);
        cr = R * k; cg = Gn * k; cb = B * k;
        cr += (255 - cr) * shine; cg += (255 - cg) * shine; cb += (255 - cb) * shine;
        if (finish === 'pearl') {
          const m = clamp(glint + Math.max(0, k - 0.9) * 4, 0, 1) * 0.55;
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
  // A silver or yellow caliper takes a colour by how light each pixel is, so its bolts and its shading stay.
  // `level` is how light that caliper is where it is neither lit nor shaded.
  function tint(layer, mask, hex, level = SILVER) {
    const { c, x, image } = editable(layer);
    const cover = editable(mask).image.data, px = image.data;
    const n = parseInt(hex.slice(1), 16), paint = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    for (let i = 0; i < px.length; i += 4) {
      const t = cover[i + 3] / 255;
      if (!t || !px[i + 3]) continue;
      const light = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) / 256 / level;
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
  // The layers a look is drawn from: the car's own, or with a kit's own wheels once those have arrived.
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
  // What the parts on the car add up to, a whole kit's or picked one by one; null with none or an overlay.
  const loose = (geo, look) => (geo.photo && !overlaid(fitted(geo, look)) ? G.BODY.reach(geo.photo, CARS[geo.photo], look, geo.L) : null);
  const frame = (geo, slot, kit) => G.BODY.frame(geo.photo, CARS[geo.photo], slot, kit);
  // How far a look's kit or parts stick out behind the tail, and past the nose, in cm.
  const overhang = (geo, look) => {
    const kit = fitted(geo, look), parts = loose(geo, look);
    if (parts) return parts.back;
    return overlaid(kit) ? Math.max(0, (CARS[geo.photo].x0 - kit.u) / CARS[geo.photo].ppc) : 0;
  };
  const nose = (geo, look) => {
    const parts = loose(geo, look);
    return parts ? parts.front : 0;
  };
  // How far the body drops, in cm. A low splitter limits it, or a kit car would sit through the road.
  const sag = (geo, look) => {
    const kit = fitted(geo, look), parts = loose(geo, look);
    const clear = parts ? clamp(parts.clear, 1, 10) : overlaid(kit) ? kit.clear : 10;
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
    const kit = fitted(geo, look), over = overlaid(kit) && layers[geo.photo].kits[look.photoKit];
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
    const cover = V.cover && scratch();
    if (cover) {
      cover.fillStyle = '#000';
      cover.fillRect(0, 0, cover.canvas.width, cover.canvas.height);
      draw(cover, place(V.cover, 0, 0));
    }
    const steel = G.BODY.fit(art, { carId: geo.photo, car, look, cover, frame: { k, padX, top }, overlay: layer && (() => draw(art, layer)) });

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
      if (cover) recoat(image, cover.getImageData(0, 0, work.canvas.width, work.canvas.height).data, target, look.finish, vinyl);
      else respray(image, car.base, target, look.finish, vinyl, car.blue, false, car.sealed);
      work.putImageData(image, 0, 0);
      ctx.drawImage(work.canvas, 0, 0);
    }
    // Finding paint by colour can catch things that are not paint. Those are put back.
    if (!cover && (target || look.decal)) {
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
        ? [look.caliperOwn ? tint(L.base, L.mask, look.caliperOwn, w.level) : L.base, L.face, L.ring]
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

  // The exhaust mouths of a fitted part, in cm, or null where the renderer draws the pipes. A car may give
  // its own picture's, used until the exhaust is upgraded.
  function mouths(geo, look) {
    if (!geo.photo) return null;
    const car = CARS[geo.photo], at = G.BODY.pipes(geo.photo, look) || (!look.exhaust && car.mouths);
    return at && at.map(([u, v, r]) => {
      const [x, y] = toCm(car, [u, v]);
      return { x, y, r: r / car.ppc, dx: -1, dy: 0 };
    });
  }

  G.PHOTO = { load, loadKits, ready, paintBody, wells, wheel, stockWheels, tyre, ppc, intake, mouths, kits, overhang, nose, sag, seat, lamps, frame, picture, shrink };
})(window.G = window.G || {});
