/**
 * Free pictures: photos and old art, all CC0 or in the public domain, from
 * Wikimedia Commons and cropped to 2:3. `thumbs.webp` holds them in this order,
 * seven to a row. Saves and the album use the ids, so keep them.
 */
export interface Picture {
  id: string
  title: string
  by: string
  /** Crowded or strange pictures, kept for the harder boards. */
  busy: boolean
  license: 'CC0' | 'Public domain'
  source: string
}

export const PICTURES: readonly Picture[] = [
  { id: 'tulips', title: 'Tulip stall', by: 'John-Mark Kuznietsov', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Colorful_tulip_bouquets_(Unsplash).jpg" },
  { id: 'bunches', title: 'Tulip bunches', by: 'Caroline Ingebrigtsen', busy: true, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Tulip_bouquets_in_pink_paper_(Unsplash).jpg" },
  { id: 'puppy', title: 'Porch puppy', by: 'Unknown photographer', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Puppy_filtered.jpg" },
  { id: 'corgi', title: 'Happy corgi', by: 'Huoadg5888', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Fawn_and_white_Welsh_Corgi_puppy_standing_on_rear_legs_and_sticking_out_the_tongue.jpg" },
  { id: 'kitten', title: 'Orange kitten', by: 'Leo Rodman', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:A_kitten_in_the_hand_(Flickr).jpg" },
  { id: 'rosecat', title: 'Kitten and rose', by: 'Dimitri Houtteman', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:A_curious_kitten_(Pixabay).jpg" },
  { id: 'cakes', title: 'Berry cakes', by: 'Brina Blum', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Christmas_Dessert_(Unsplash).jpg" },
  { id: 'beans', title: 'Jelly beans', by: 'Jebulon', busy: true, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Bonbons_color%C3%A9s.jpg" },
  { id: 'balloons', title: 'Balloon festival', by: 'Jiafei Slay Queen', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Hot_Air_Balloon_in_festival_Bueng_Boraphet.jpg" },
  { id: 'parrot', title: 'Blue macaw', by: 'Christopher Kuszajewski', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Macaw_parrot_sitting_on_a_tree_branch.jpg_.jpg" },
  { id: 'pencils', title: 'Pencil wheel', by: 'Pixel.la', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Creative-desk-pens-school-2_(24300233966).jpg" },
  { id: 'tang', title: 'Blue tang', by: 'Jim Maragos, U.S. Fish and Wildlife Service', busy: false, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Coral_reef_fish_pacific_blue_tan_paracanthurus_hepatus.jpg" },
  { id: 'market', title: 'Bazaar', by: 'Wei Pan', busy: true, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Lanterns_at_a_bazaar_(Unsplash).jpg" },
  { id: 'neon', title: 'Neon arcade', by: 'lumoplank', busy: true, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Osaka_Neon_-_OsakaNeon6677.jpg" },
  { id: 'boat', title: 'Painted boat', by: 'Jebulon', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Colorful_boat_Nea_Artaki_Euboea_Greece.jpg" },
  { id: 'chameleon', title: 'Hidden chameleon', by: 'Movingsaletoday', busy: false, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Jackson%27s_Chameleon_2_edit1.jpg" },
  { id: 'peacock', title: 'Peacock fan', by: 'Bernard Spragg', busy: true, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Peacock_(11)_(8315376663).jpg" },
  { id: 'castle', title: 'Hilltop castle', by: 'Library of Congress', busy: false, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Neuschwanstein_Castle_LOC_print_rotated.jpg" },
  { id: 'umbrellas', title: 'Umbrella street', by: 'Malcolmxl5', busy: false, license: 'CC0', source: "https://commons.wikimedia.org/wiki/File:Umbrellas_in_Coppergate_Walk_Sep24.jpg" },
  { id: 'proverbs', title: 'Netherlandish Proverbs', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Pieter_Brueghel_the_Elder_-_The_Dutch_Proverbs_-_Google_Art_Project.jpg" },
  { id: 'games', title: 'Children’s Games', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Pieter_Bruegel_the_Elder_-_Children%E2%80%99s_Games_-_Google_Art_Project.jpg" },
  { id: 'babel', title: 'The Tower of Babel', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Pieter_Bruegel_the_Elder_-_The_Tower_of_Babel_(Rotterdam)_-_Google_Art_Project_-_edited.jpg" },
  { id: 'rebel', title: 'Fall of the Rebel Angels', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Pieter_Bruegel_I-Fall_of_rebel_Angels_(merge).jpg" },
  { id: 'gallery', title: 'Views of Modern Rome', by: 'Giovanni Paolo Panini', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Giovanni_Paolo_Pannini_-_Picture_Gallery_with_Views_of_Modern_Rome_-_Google_Art_Project.jpg" },
  { id: 'bouquet', title: 'Flowers in a Vase', by: 'Jan Brueghel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Jan_Brueghel_the_Elder_-_Flowers_in_a_Vase_with_a_Clump_of_Cyclamen_and_Precious_Stones.jpg" },
  { id: 'frogs', title: 'Frogs', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Batrachia.jpg" },
  { id: 'spiders', title: 'Spiders', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Arachnida.jpg" },
  { id: 'boxfish', title: 'Boxfish', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Ostraciontes.jpg" },
  { id: 'menagerie', title: 'Circus menagerie', by: 'Barnum & Bailey poster', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Flickr_-_%E2%80%A6trialsanderrors_-_The_realistic_jungle_menagerie,_circus_poster_for_Barnum_%5E_Bailey,_1897.jpg" },
  { id: 'cats', title: 'Cats of the Tokaido', by: 'Utagawa Kuniyoshi', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Cats_suggested_as_the_fifty-three_stations_of_the_Tokaido.jpg" },
  { id: 'vertumnus', title: 'Vertumnus', by: 'Giuseppe Arcimboldo', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Vertumnus_%C3%A5rstidernas_gud_m%C3%A5lad_av_Giuseppe_Arcimboldo_1591_-_Skoklosters_slott_-_91503.jpg" },
  { id: 'summer', title: 'Summer', by: 'Giuseppe Arcimboldo', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Giuseppe_Arcimboldo_-_Summer_-_Google_Art_Project.jpg" },
  { id: 'librarian', title: 'The Librarian', by: 'After Giuseppe Arcimboldo', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Guiseppe_Arcimboldo,_copy%3F,_after%3F_-_The_Librarian_-_Google_Art_Project.jpg" },
  { id: 'anemones', title: 'Sea anemones', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Actiniae.jpg" },
  { id: 'jellies', title: 'Jellyfish', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Discomedusae_8.jpg" },
  { id: 'slugs', title: 'Sea slugs', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Nudibranchia.jpg" },
  { id: 'hummingbirds', title: 'Hummingbirds', by: 'Ernst Haeckel', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Haeckel_Trochilidae.jpg" },
  { id: 'skeleton', title: 'The Skeleton Spectre', by: 'Utagawa Kuniyoshi', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Takiyasha_the_Witch_and_the_Skeleton_Spectre_2.jpg" },
  { id: 'griet', title: 'Dulle Griet', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Dulle_Griet,_by_Pieter_Brueghel_(I).jpg" },
  { id: 'garden', title: 'Cottage garden', by: 'Gustav Klimt', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Bauerngarten_Klimt_1907.jpg" },
  { id: 'ark', title: 'Into the Ark', by: 'Jan Brueghel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:The_Entry_of_the_Animals_into_Noah%27s_Ark_by_Jan_Brueghel_the_Elder.jpg" },
  { id: 'carnival', title: 'Carnival and Lent', by: 'Pieter Bruegel the Elder', busy: true, license: 'Public domain', source: "https://commons.wikimedia.org/wiki/File:Bruegel,_Pieter_(I)_-_The_Fight_Between_Carnival_and_Lent_-_Kunsthistorisches_Museum_GG_1016.jpg" },
]
