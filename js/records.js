/* The records — 盤. One line each, and this is the only place to change them.
   track: the song's number in Apple's catalogue (the last number in its Apple Music link, after ?i=).
   Its half-minute preview is what plays. cover: the sleeve, as Apple serves it. tint: its spine, and the sleeve until the cover arrives.
   store: the country whose shop has it, when that isn't the American one. */
const art = (path) => `https://is1-ssl.mzstatic.com/image/thumb/${path}/600x600bb.jpg`;
export const RECORDS = [
  { title: "In Rainbows", artist: "Radiohead", song: "Weird Fishes / Arpeggi", track: 1109715168, album: 1109714933, tint: "#2a1d18", cover: art("Music126/v4/dd/50/c7/dd50c790-99ac-d3d0-5ab8-e3891fb8fd52/634904032463.png") },
  { title: "Blonde", artist: "Frank Ocean", song: "Seigfried", track: 1146195726, album: 1146195596, tint: "#d9d6cf", cover: art("Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg") },
  { title: "The No. 1's", artist: "The Supremes", song: "You Can't Hurry Love", track: 1440739843, album: 1440739742, tint: "#b52a68", cover: art("Music122/v4/e0/45/42/e04542ac-f078-2f00-5395-80f1b7cae5dc/07UMGIM04751.rgb.jpg") },
  { title: "Sticky Fingers", artist: "The Rolling Stones", song: "Wild Horses", track: 1440812675, album: 1440812661, tint: "#1d1b1b", cover: art("Music112/v4/7f/e0/b4/7fe0b4da-36cd-a1d0-0f19-ef3fec18e3cd/08UMGIM15742.rgb.jpg") },
  { title: "Collection", artist: "Makoto Matsushita", song: "September Rain", track: 1501743731, album: 1501743599, store: "jp", tint: "#e6e0a0", cover: art("Music114/v4/ac/36/79/ac3679e1-14e9-29f9-e3a9-15a4064b0a36/190295252205.jpg") },
];
