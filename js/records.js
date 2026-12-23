/* The records — 盤. One line each, and this is the only place to change them.
   track: the song's number in Apple's catalogue (the last number in its Apple Music link, after ?i=).
   Its half-minute preview is what plays. cover: the sleeve, as Apple serves it. tint: its spine, and the sleeve until the cover arrives. */
const art = (path) => `https://is1-ssl.mzstatic.com/image/thumb/${path}/600x600bb.jpg`;
export const RECORDS = [
  { title: "Ziggy Stardust", artist: "David Bowie", song: "Starman", track: 1039797280, album: 1039796877, tint: "#3b2f2a", cover: art("Music114/v4/5f/fa/56/5ffa56c2-ea1f-7a17-6bad-192ff9b6476d/825646124206.jpg") },
  { title: "Blonde", artist: "Frank Ocean", song: "Pink + White", track: 1146195714, album: 1146195596, tint: "#d9d6cf", cover: art("Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg") },
  { title: "Ctrl", artist: "SZA", song: "The Weekend", track: 1239977718, album: 1239977075, tint: "#27382f", cover: art("Music124/v4/a2/bc/ad/a2bcad46-b389-4be1-8bac-5a0959b0b8e4/886446548449.jpg") },
  { title: "Abbey Road", artist: "The Beatles", song: "Here Comes the Sun", track: 1441164589, album: 1441164426, tint: "#4c6a86", cover: art("Music112/v4/df/db/61/dfdb615d-47f8-06e9-9533-b96daccc029f/18UMGIM31076.rgb.jpg") },
  { title: "channel ORANGE", artist: "Frank Ocean", song: "Thinkin Bout You", track: 1440766128, album: 1440765580, tint: "#d9691f", cover: art("Music125/v4/04/f8/63/04f863fc-2852-604f-c910-a97ac069506b/12UMGIM40339.rgb.jpg") },
];
