/**
 * Situations de jeu de l'onglet « Progresser ».
 *
 * Terrain vu de dessus, en mètres : x de 0 à 10, y de 0 (ta vitre du fond) à 20 (la leur), filet à y = 10.
 * La bonne réponse est toujours la première de la liste : l'ordre est mélangé à l'affichage.
 * Pour ajouter une situation, il suffit d'ajouter une entrée à la fin (les identifiants ne doivent pas changer).
 */

export const THEMES = {
  filet: "Au filet",
  fond: "Au fond",
  lobs: "Lobs et smashs",
  vitres: "Les vitres",
  service: "Service et retour",
  equipe: "Jouer à deux",
} as const;
export type ThemeKey = keyof typeof THEMES;

type Point = [x: number, y: number];
export type SituationOption = {
  text: string;
  /** Trajet de la balle à partir de sa position */
  ball?: Point[];
  /** Trajectoire haute (lob, bandeja) */
  high?: boolean;
  /** Déplacement du joueur */
  move?: Point;
};
export type Situation = {
  id: string;
  theme: ThemeKey;
  title: string;
  text: string;
  me: Point;
  mate: Point;
  opponents: [Point, Point];
  ball: Point;
  options: [SituationOption, SituationOption, SituationOption];
  why: string;
  rule: string;
};

const NET_R: Point = [7.3, 7.4];
const NET_L: Point = [2.7, 7.4];
const BACK_R: Point = [7.4, 2.2];
const BACK_L: Point = [2.6, 2.2];
const OPP_NET: [Point, Point] = [[2.8, 12.6], [7.2, 12.6]];
const OPP_BACK: [Point, Point] = [[2.6, 17.8], [7.4, 17.8]];

export const SITUATIONS: Situation[] = [
  // ---------------------------------------------------------- Au filet
  {
    id: "filet-1", theme: "filet", title: "Balle dans les pieds",
    text: "Tu es au filet. La balle arrive sous le niveau du filet.",
    me: NET_R, mate: NET_L, opponents: OPP_BACK, ball: [6.9, 7.9],
    options: [
      { text: "Volée douce et profonde au milieu", ball: [[5, 18.6]] },
      { text: "Volée ferme le long de la ligne", ball: [[9.4, 16.8]] },
      { text: "Volée courte juste derrière le filet", ball: [[7.3, 11.2]] },
    ],
    why: "Sous le filet, tu dois lever la balle. Si tu attaques, tu leur offres une balle haute. Profonde et au milieu, elle les garde au fond.",
    rule: "Balle basse : place-la. Balle haute : attaque-la.",
  },
  {
    id: "filet-2", theme: "filet", title: "Balle à hauteur d'épaule",
    text: "La balle arrive haute et lente. Tes adversaires sont au fond.",
    me: NET_R, mate: NET_L, opponents: OPP_BACK, ball: [6.8, 8],
    options: [
      { text: "Volée appuyée vers le coin, sans forcer", ball: [[1.2, 18.4]] },
      { text: "Volée de toutes tes forces au centre", ball: [[5, 19.8], [5, 14]] },
      { text: "Volée douce au milieu", ball: [[5, 16]] },
    ],
    why: "Frappée trop fort, la balle rebondit haut sur la vitre et leur laisse du temps. À 80 % vers le coin, elle s'éteint au pied de la vitre.",
    rule: "C'est la vitre qui gagne le point, pas ton bras.",
  },
  {
    id: "filet-3", theme: "filet", title: "À quelle distance du filet ?",
    text: "Vous venez de prendre le filet. Où te places-tu ?",
    me: [7.3, 6], mate: NET_L, opponents: OPP_BACK, ball: [3, 17.4],
    options: [
      { text: "À deux ou trois mètres du filet", move: [7.3, 7.4] },
      { text: "Collé au filet", move: [7.3, 9.2] },
      { text: "Sur la ligne de service", move: [7.3, 3.2] },
    ],
    why: "Collé au filet, le premier lob te passe. Sur la ligne de service, tout arrive dans tes pieds. Entre les deux, tu gères la volée et le lob.",
    rule: "Au filet, garde la place de reculer.",
  },
  {
    id: "filet-4", theme: "filet", title: "La balle part dans un coin",
    text: "Ta volée part dans le coin gauche. Toi, tu es à droite.",
    me: NET_R, mate: NET_L, opponents: [[1.4, 18.2], [6.6, 17.4]], ball: [1.6, 17.6],
    options: [
      { text: "Je glisse vers la gauche, avec mon partenaire", move: [5.7, 7.4] },
      { text: "Je reste au centre de mon côté", move: [7.5, 7.4] },
      { text: "Je recule pour voir venir", move: [7.3, 4.4] },
    ],
    why: "Le filet se couvre à deux, du côté de la balle. Vous fermez la ligne et le milieu, et vous laissez l'angle le plus difficile à jouer.",
    rule: "La balle bouge, la paire bouge avec elle.",
  },
  {
    id: "filet-5", theme: "filet", title: "Adversaire sorti sur le côté",
    text: "L'adversaire de gauche a été attiré contre la grille. La balle revient haute sur toi.",
    me: NET_R, mate: NET_L, opponents: [[0.7, 14.6], [7.4, 17.6]], ball: [6.7, 8],
    options: [
      { text: "Volée dans l'espace, entre les deux", ball: [[3.8, 17.6]] },
      { text: "Volée sur le joueur contre la grille", ball: [[0.9, 14]] },
      { text: "Volée sur le joueur de droite", ball: [[7.4, 17]] },
    ],
    why: "Un joueur est hors position : l'autre ne peut pas couvrir tout le terrain. Joue là où il n'y a personne, sans chercher la ligne.",
    rule: "Regarde d'abord l'espace, ensuite la balle.",
  },
  {
    id: "filet-6", theme: "filet", title: "Quatre joueurs au filet",
    text: "Tout le monde est au filet et la balle arrive vite sur toi.",
    me: NET_R, mate: NET_L, opponents: OPP_NET, ball: [6.9, 8.3],
    options: [
      { text: "Blocage court, dans leurs pieds", ball: [[7, 11.9]] },
      { text: "Grand geste pour accélérer", ball: [[8.8, 13.8]] },
      { text: "Volée haute et profonde au centre", ball: [[5, 15.5]] },
    ],
    why: "Tu n'as pas le temps d'armer. Un geste court vers les pieds les oblige à lever la balle, et la suivante est pour toi.",
    rule: "Plus ça va vite, plus le geste est court.",
  },
  {
    id: "filet-7", theme: "filet", title: "Balle courte à finir",
    text: "Tes adversaires sont contre leur vitre du fond. La balle flotte juste devant le filet.",
    me: [6.6, 8.4], mate: NET_L, opponents: [[2.8, 19], [7.2, 19]], ball: [6.2, 9.1],
    options: [
      { text: "Volée courte en angle, vers la grille", ball: [[9.6, 12.4]] },
      { text: "Volée profonde au milieu", ball: [[5, 18.6]] },
      { text: "Lob par-dessus", ball: [[5, 19]], high: true },
    ],
    why: "Ils ont tout le terrain à remonter. La balle courte et en angle est la plus longue à rattraper, et la grille rend le rebond imprévisible.",
    rule: "Loin du filet, ils craignent la balle courte.",
  },
  {
    id: "filet-8", theme: "filet", title: "Il a déjà anticipé",
    text: "L'adversaire de droite court vers la diagonale avant même ta volée.",
    me: NET_R, mate: NET_L, opponents: [[2.4, 17.6], [4.6, 17.2]], ball: [7, 8.1],
    options: [
      { text: "Volée le long de la ligne, sans forcer", ball: [[8.8, 17.6]] },
      { text: "Volée croisée plus appuyée", ball: [[2, 18.4]] },
      { text: "Volée au milieu", ball: [[4.8, 17.6]] },
    ],
    why: "Il est parti trop tôt et son côté est vide. Pas besoin de puissance : une balle propre dans l'espace suffit.",
    rule: "Joue le contre-pied, pas le coup de force.",
  },

  // ---------------------------------------------------------- Au fond
  {
    id: "fond-1", theme: "fond", title: "Ils tiennent le filet",
    text: "Tu es au fond, la balle arrive tranquillement. Tes deux adversaires sont au filet.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.8],
    options: [
      { text: "Lob profond", ball: [[3, 18.4]], high: true },
      { text: "Frappe forte au milieu", ball: [[5, 12.6]] },
      { text: "Balle courte derrière le filet", ball: [[7, 11.2]] },
    ],
    why: "Le lob est le seul coup qui les oblige à quitter le filet. Une frappe forte arrive à hauteur de volée : c'est ce qu'ils attendent.",
    rule: "Au fond, pense d'abord au lob.",
  },
  {
    id: "fond-2", theme: "fond", title: "Ils attendent ton lob",
    text: "Tes adversaires reculent déjà d'un pas pour ton prochain lob.",
    me: BACK_R, mate: BACK_L, opponents: [[2.8, 14.2], [7.2, 14.2]], ball: [6.9, 2.8],
    options: [
      { text: "Balle lente dans leurs pieds", ball: [[6.6, 13.2]] },
      { text: "Lob quand même, plus haut", ball: [[7, 17]], high: true },
      { text: "Frappe forte sur la ligne", ball: [[9.3, 15]] },
    ],
    why: "En reculant, ils découvrent leurs pieds. Une balle lente et basse (la « chiquita ») les force à volleyer de bas en haut, et vous pouvez avancer.",
    rule: "Alterne le haut et le bas : ils ne sauront plus où se placer.",
  },
  {
    id: "fond-3", theme: "fond", title: "Ton lob est réussi",
    text: "Ton lob est profond, tes adversaires courent vers leur fond.",
    me: BACK_R, mate: BACK_L, opponents: [[2.8, 16.8], [7.2, 16.8]], ball: [3, 17.6],
    options: [
      { text: "On monte tous les deux au filet", move: [7.3, 7.4] },
      { text: "Je reste au fond par sécurité", move: [7.4, 2] },
      { text: "Je monte seul, vite", move: [5, 8.6] },
    ],
    why: "Un bon lob ne rapporte rien si vous restez au fond. Montez ensemble pendant qu'ils reculent, c'est le moment où ils ne peuvent pas attaquer.",
    rule: "Un lob réussi se paie au filet.",
  },
  {
    id: "fond-4", theme: "fond", title: "Ton lob est trop court",
    text: "Ton lob retombe à mi-terrain, l'adversaire arme son smash.",
    me: [7.3, 4.6], mate: BACK_L, opponents: [[2.8, 12.6], [6.6, 13.2]], ball: [6.5, 13],
    options: [
      { text: "Je recule et je me prépare à défendre", move: [7.4, 1.8] },
      { text: "Je monte au filet pour le gêner", move: [7.2, 8] },
      { text: "Je reste où je suis", move: [7.3, 4.4] },
    ],
    why: "Au milieu du terrain, le smash arrive dans tes pieds ou dans ton corps. Au fond, tu gagnes une seconde et tu as la vitre avec toi.",
    rule: "Lob court : au fond, bas sur les jambes, et on se bat.",
  },
  {
    id: "fond-5", theme: "fond", title: "Où passer ?",
    text: "Chacun tient bien son couloir au filet. Tu dois jouer bas.",
    me: BACK_R, mate: BACK_L, opponents: [[2.2, 12.6], [7.8, 12.6]], ball: [6.9, 2.8],
    options: [
      { text: "Entre les deux, au milieu", ball: [[5, 13.6]] },
      { text: "Dans le couloir de droite", ball: [[9.5, 13.6]] },
      { text: "Sur le corps du joueur de gauche", ball: [[2.3, 12.4]] },
    ],
    why: "Au centre, le filet est plus bas, tu as de la marge des deux côtés et ils hésitent : à qui la balle ?",
    rule: "Dans le doute, vise le milieu.",
  },
  {
    id: "fond-6", theme: "fond", title: "Pris au milieu du terrain",
    text: "Tu te retrouves entre la ligne de service et le filet, la balle est chez eux.",
    me: [7.2, 5.4], mate: BACK_L, opponents: [[3.2, 15.8], [7.2, 17.4]], ball: [3.4, 15.4],
    options: [
      { text: "Je rejoins mon partenaire au fond", move: [7.4, 2] },
      { text: "Je reste, je verrai bien", move: [7.2, 5.4] },
      { text: "Je monte seul au filet", move: [7.2, 7.6] },
    ],
    why: "Au milieu, tout arrive dans tes pieds. Ton partenaire est au fond : si tu montes seul, le terrain est coupé en deux. Rejoins-le.",
    rule: "Au filet ou au fond, jamais entre les deux.",
  },
  {
    id: "fond-7", theme: "fond", title: "Tu montes, la balle arrive",
    text: "Tu avances vers le filet. La balle arrive dans tes pieds à mi-chemin.",
    me: [7.2, 4.8], mate: [2.8, 5.2], opponents: OPP_BACK, ball: [6.9, 5.4],
    options: [
      { text: "Je m'arrête, je bloque profond, puis je finis de monter", ball: [[4.8, 18.4]] },
      { text: "Je frappe fort en courant", ball: [[8.6, 15]] },
      { text: "Je joue une balle courte en courant", ball: [[7, 11.4]] },
    ],
    why: "En courant, tu perds l'équilibre et la balle. Un court arrêt, un blocage profond, et vous terminez la montée pendant qu'ils reculent.",
    rule: "Monter, c'est aussi savoir s'arrêter.",
  },
  {
    id: "fond-8", theme: "fond", title: "Vent dans ton dos",
    text: "Vous jouez dehors. Le vent souffle vers tes adversaires, tu veux lober.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.8],
    options: [
      { text: "Lob plus court que d'habitude", ball: [[3.2, 17.6]], high: true },
      { text: "Lob normal", ball: [[3, 20.6]], high: true },
      { text: "Lob le plus haut possible", ball: [[3, 21.2]], high: true },
    ],
    why: "Le vent allonge la balle : ton lob habituel finira dans la vitre sans rebond, donc point perdu. Vise plus court, et moins haut.",
    rule: "Dehors, sens le vent avant chaque jeu.",
  },

  // ---------------------------------------------------------- Lobs et smashs
  {
    id: "lobs-1", theme: "lobs", title: "Le lob t'a dépassé",
    text: "Tu cours vers le fond, la balle est déjà derrière toi.",
    me: [7.2, 4.4], mate: NET_L, opponents: OPP_NET, ball: [7.4, 1.8],
    options: [
      { text: "Je laisse la vitre me la rendre et je lobe", ball: [[7.4, 0.2], [7.3, 2.6], [3, 18.2]], high: true },
      { text: "Je smashe en reculant", ball: [[7.6, 9.6]] },
      { text: "Je frappe fort dès que je peux", ball: [[7, 12.4]] },
    ],
    why: "En retard, tu n'as ni appui ni angle. La vitre te redonne du temps, et le lob te redonne une chance de reprendre le filet.",
    rule: "En retard : une balle de plus, pas un exploit.",
  },
  {
    id: "lobs-2", theme: "lobs", title: "Lob à mi-terrain",
    text: "Le lob arrive au-dessus de toi, vers ta ligne de service. Tes adversaires commencent à monter.",
    me: [7.2, 4.4], mate: [2.8, 5.6], opponents: [[2.8, 15.4], [7.2, 15.4]], ball: [7.1, 4.2],
    options: [
      { text: "Bandeja profonde, puis retour au filet", ball: [[1.6, 18.2]], high: true },
      { text: "Smash à pleine puissance", ball: [[5, 14], [5, 19.8], [5, 13]] },
      { text: "Je laisse rebondir et je défends", ball: [[7.4, 0.2], [7.2, 2.4], [6, 13]] },
    ],
    why: "À cette distance, un smash revient de la vitre et te trahit. La bandeja ne cherche pas le point : elle vous garde le filet.",
    rule: "Loin du filet, contrôle. Près du filet, termine.",
  },
  {
    id: "lobs-3", theme: "lobs", title: "Lob très court",
    text: "Leur lob est raté : la balle retombe tout près du filet, devant toi.",
    me: [6.8, 7.6], mate: NET_L, opponents: OPP_BACK, ball: [6.6, 8.6],
    options: [
      { text: "Smash à plat, pour finir", ball: [[6, 13], [5.4, 19.8], [5, 11]] },
      { text: "Bandeja prudente", ball: [[2, 17.6]], high: true },
      { text: "Je laisse rebondir", ball: [[6.8, 6.4]] },
    ],
    why: "Près du filet, l'angle est en ta faveur : la balle rebondit haut et loin d'eux. C'est la balle à terminer, profites-en.",
    rule: "Une balle facile se finit tout de suite.",
  },
  {
    id: "lobs-4", theme: "lobs", title: "Où lober ?",
    text: "Tes deux adversaires sont droitiers et au filet.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.8],
    options: [
      { text: "Profond, au-dessus de leur côté revers", ball: [[8.8, 18.4]], high: true },
      { text: "Au milieu, assez court", ball: [[5, 14.4]], high: true },
      { text: "Le plus haut possible, n'importe où", ball: [[5, 16.4]], high: true },
    ],
    why: "Côté revers, un droitier ne peut presque pas smasher. Il doit reculer en tournant et te rend une balle défensive.",
    rule: "Un lob se vise : profond, et sur le revers.",
  },
  {
    id: "lobs-5", theme: "lobs", title: "Juste après ta bandeja",
    text: "Tu viens de jouer une bandeja en reculant.",
    me: [7.2, 4.2], mate: [2.8, 6.4], opponents: OPP_BACK, ball: [2.2, 17.4],
    options: [
      { text: "Je remonte au filet tout de suite", move: [7.2, 7.4] },
      { text: "Je regarde où elle retombe", move: [7.2, 4.2] },
      { text: "Je recule au fond", move: [7.4, 1.8] },
    ],
    why: "La bandeja sert à garder le filet. Si tu restes sur place, tu l'as jouée pour rien : la balle suivante arrive dans tes pieds.",
    rule: "Bandeja, puis trois pas vers l'avant.",
  },
  {
    id: "lobs-6", theme: "lobs", title: "Ils lobent à chaque fois",
    text: "Vous perdez le filet à chaque échange sur un lob.",
    me: [7.3, 8.4], mate: [2.7, 8.4], opponents: OPP_BACK, ball: [6.8, 17.2],
    options: [
      { text: "Je me tiens un mètre plus loin du filet", move: [7.3, 7] },
      { text: "Je colle le filet pour les gêner", move: [7.3, 9.2] },
      { text: "Je reste, le prochain sera court", move: [7.3, 8.4] },
    ],
    why: "Un mètre de recul suffit à toucher la plupart de leurs lobs en bandeja. Ils devront lober plus loin, donc prendre plus de risques.",
    rule: "Adapte ta place à leur coup préféré.",
  },
  {
    id: "lobs-7", theme: "lobs", title: "Contre un gros smasheur",
    text: "L'adversaire de droite punit chacun de tes lobs un peu courts.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.8],
    options: [
      { text: "Balles basses, et lobs profonds sur l'autre joueur", ball: [[2.2, 18.4]], high: true },
      { text: "Lob un peu plus haut sur lui", ball: [[7.2, 15.6]], high: true },
      { text: "Frappe forte sur lui pour l'user", ball: [[7.2, 12.4]] },
    ],
    why: "Garde le lob, mais choisis à qui tu l'envoies. Profond et sur son partenaire, son arme ne sert plus à rien.",
    rule: "Prive-le de son coup préféré.",
  },
  {
    id: "lobs-8", theme: "lobs", title: "Bien placé sous le lob",
    text: "Tu es en place et en équilibre, un peu devant ta ligne de service. L'adversaire de gauche surveille le centre.",
    me: [6.8, 5.6], mate: NET_L, opponents: [[3.8, 17.4], [7.2, 17.8]], ball: [6.6, 5.8],
    options: [
      { text: "Víbora vers la vitre latérale", ball: [[0.6, 16.8], [1.4, 18.8]] },
      { text: "Smash à plat au centre", ball: [[5, 15], [5, 19.8], [5, 14]] },
      { text: "Bandeja courte au milieu", ball: [[5, 14.6]], high: true },
    ],
    why: "En équilibre, tu peux accélérer avec de l'effet. Vers la vitre latérale, la balle reste basse et l'éloigne du centre.",
    rule: "L'équilibre décide du coup, pas l'envie.",
  },

  // ---------------------------------------------------------- Les vitres
  {
    id: "vitres-1", theme: "vitres", title: "Balle longue et rapide",
    text: "La balle rebondit loin et file vers ta vitre du fond.",
    me: [7.2, 2.8], mate: BACK_L, opponents: OPP_NET, ball: [7.4, 1.8],
    options: [
      { text: "Je la laisse passer et je joue après la vitre", ball: [[7.5, 0.2], [7.3, 2.8], [3, 18.2]], high: true },
      { text: "Je la prends tout de suite, en reculant", ball: [[7.2, 9.7]] },
      { text: "Je la bloque au rebond", ball: [[6.8, 12.4]] },
    ],
    why: "Après la vitre, la balle est plus lente, plus haute et devant toi. Avant, tu joues en reculant, sans force ni contrôle.",
    rule: "Balle rapide et profonde : fais confiance à la vitre.",
  },
  {
    id: "vitres-2", theme: "vitres", title: "Où attendre la balle ?",
    text: "La balle va toucher ta vitre du fond et revenir.",
    me: [7.4, 1.6], mate: BACK_L, opponents: OPP_NET, ball: [6.4, 1],
    options: [
      { text: "De côté, à deux mètres de la vitre", move: [7.6, 2.6] },
      { text: "Collé à la vitre", move: [7.4, 0.6] },
      { text: "Dans l'axe de la balle", move: [6.4, 2] },
    ],
    why: "La balle revient vers le filet : laisse-lui la place de sortir, puis avance avec elle. Collé à la vitre, elle est déjà passée.",
    rule: "Écarte-toi d'abord, avance ensuite.",
  },
  {
    id: "vitres-3", theme: "vitres", title: "Double vitre",
    text: "La balle touche la vitre du fond, puis celle du côté.",
    me: [7.6, 2.4], mate: BACK_L, opponents: OPP_NET, ball: [9.2, 0.6],
    options: [
      { text: "Je m'écarte du coin et je tourne avec elle", move: [6.6, 2.8] },
      { text: "Je fonce dans le coin", move: [9.2, 1.2] },
      { text: "Je tends la raquette sans bouger", move: [7.7, 2.3] },
    ],
    why: "Deux vitres renvoient la balle vers le centre. Dans le coin, tu te fais enfermer. Écarté, tu la vois sortir et tu la joues devant toi.",
    rule: "Le coin est un piège : sors-en.",
  },
  {
    id: "vitres-4", theme: "vitres", title: "Vitre latérale d'abord",
    text: "La balle touche la vitre du côté, puis part vers celle du fond.",
    me: [8.2, 2.6], mate: BACK_L, opponents: OPP_NET, ball: [9.7, 2],
    options: [
      { text: "Je me décale vers le centre", move: [6.2, 2.8] },
      { text: "Je reste contre la vitre latérale", move: [9.2, 2.8] },
      { text: "Je recule vers la vitre du fond", move: [8.2, 0.8] },
    ],
    why: "Elle va rebondir vers le milieu du terrain. Pars avant elle, tu auras le temps de choisir ton coup.",
    rule: "Lis la première vitre, pars vers la sortie.",
  },
  {
    id: "vitres-5", theme: "vitres", title: "Presque perdue",
    text: "La balle a rebondi, elle est derrière toi, tout près de ta vitre.",
    me: [7.4, 2], mate: BACK_L, opponents: OPP_NET, ball: [7.4, 0.8],
    options: [
      { text: "Je la joue contre ma propre vitre, vers le haut", ball: [[7.4, 0.1], [5, 15.8]], high: true },
      { text: "Je la frappe entre les jambes", ball: [[7.2, 9.6]] },
      { text: "Je la laisse, elle est perdue", move: [7.4, 2] },
    ],
    why: "Tu as le droit de t'aider de ta propre vitre. Vers le haut et assez fort, la balle repasse le filet et l'échange continue.",
    rule: "Tant qu'il n'y a pas deux rebonds, rien n'est perdu.",
  },
  {
    id: "vitres-6", theme: "vitres", title: "Balle lente et courte",
    text: "La balle rebondit à trois mètres de ta vitre, sans vitesse.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.8, 3.6],
    options: [
      { text: "J'avance et je la joue avant la vitre", ball: [[3, 18.2]], high: true },
      { text: "J'attends qu'elle revienne de la vitre", move: [7.2, 1.4] },
      { text: "Je recule pour prendre de l'élan", move: [7.4, 0.8] },
    ],
    why: "Elle n'arrivera jamais jusqu'à la vitre : elle va mourir au sol. Toutes les balles ne se jouent pas après la vitre.",
    rule: "Balle rapide : vitre. Balle lente : avance.",
  },
  {
    id: "vitres-7", theme: "vitres", title: "Belle balle après la vitre",
    text: "La balle ressort haute et loin de ta vitre. Tes adversaires se sont un peu reculés.",
    me: [7.2, 3.6], mate: BACK_L, opponents: [[2.8, 13.8], [7.2, 13.8]], ball: [6.9, 4.4],
    options: [
      { text: "J'avance et je la frappe vers le bas, au milieu", ball: [[5, 14.6]] },
      { text: "Balle courte derrière le filet", ball: [[7, 11.2]] },
      { text: "Je recule pour la jouer plus bas", move: [7.4, 1.8] },
    ],
    why: "Balle haute devant toi, adversaires un peu loin : c'est la « bajada ». Jouée de haut en bas au milieu, elle leur arrive dans les pieds.",
    rule: "Quand la vitre te donne de la hauteur, prends-la.",
  },
  {
    id: "vitres-8", theme: "vitres", title: "Smash très puissant",
    text: "Il smashe fort. La balle va taper ta vitre et repartir haut vers le filet.",
    me: [7.4, 1.6], mate: BACK_L, opponents: [[2.8, 12.6], [6.8, 11.6]], ball: [6.6, 1],
    options: [
      { text: "J'avance vite avec la balle", move: [6.8, 6] },
      { text: "Je reste contre la vitre", move: [7.2, 0.8] },
      { text: "Je pars sur le côté", move: [9.2, 2] },
    ],
    why: "Un gros smash ressort très loin de la vitre. Si tu attends au fond, elle repasse de l'autre côté. Pars vers l'avant dès l'impact.",
    rule: "Smash fort : cours vers le filet, pas vers la vitre.",
  },

  // ---------------------------------------------------------- Service et retour
  {
    id: "service-1", theme: "service", title: "Ta première balle",
    text: "Tu sers. Qu'est-ce que tu cherches ?",
    me: [7.4, 2.8], mate: NET_L, opponents: [[2.6, 18], [7.2, 17]], ball: [7.2, 3],
    options: [
      { text: "Un service placé, puis monter au filet", ball: [[1.4, 15.8]] },
      { text: "L'ace, en force", ball: [[3.4, 16.8]] },
      { text: "Un service très court", ball: [[3.6, 12]] },
    ],
    why: "Au padel, le service ne gagne presque jamais le point. Il te donne le filet : choisis une balle qui te laisse le temps d'y arriver.",
    rule: "Servir, c'est prendre le filet.",
  },
  {
    id: "service-2", theme: "service", title: "Où servir ?",
    text: "Le relanceur attend au milieu de sa zone.",
    me: [7.4, 2.8], mate: NET_L, opponents: [[2.8, 18], [7.2, 17]], ball: [7.2, 3],
    options: [
      { text: "Vers la vitre latérale", ball: [[0.9, 15.6], [0.1, 17], [0.8, 18]] },
      { text: "Droit sur lui, au centre du carré", ball: [[2.8, 16]] },
      { text: "Le plus long possible", ball: [[3.2, 16.9]] },
    ],
    why: "Après le rebond, la balle colle à la vitre latérale : difficile de la frapper proprement. Au centre, il a tout son temps.",
    rule: "Fais travailler la vitre dès le service.",
  },
  {
    id: "service-3", theme: "service", title: "Ton service est parti",
    text: "La balle traverse le filet. Où vas-tu ?",
    me: [7.4, 2.8], mate: NET_L, opponents: [[2.6, 18], [7.2, 17]], ball: [2, 15.6],
    options: [
      { text: "Au filet, à hauteur de mon partenaire", move: [7.2, 7.2] },
      { text: "Je reste derrière la ligne", move: [7.4, 2.4] },
      { text: "Je m'arrête à mi-terrain", move: [7.2, 5] },
    ],
    why: "Ton partenaire est seul au filet. Si tu tardes, le retour passe à côté de lui et vous perdez votre avantage.",
    rule: "Le service et la montée, c'est un seul geste.",
  },
  {
    id: "service-4", theme: "service", title: "Le retour",
    text: "Le serveur monte vers le filet, son partenaire y est déjà.",
    me: BACK_R, mate: [2.6, 3], opponents: [[2.8, 15], [7.2, 12.6]], ball: [7, 2.8],
    options: [
      { text: "Balle basse et lente dans les pieds du serveur", ball: [[2.9, 14.2]] },
      { text: "Frappe forte sur le joueur au filet", ball: [[7.2, 12.4]] },
      { text: "Balle courte derrière le filet", ball: [[7.6, 11.2]] },
    ],
    why: "Le serveur court : une balle lente dans ses pieds l'oblige à la relever. Au filet, l'autre n'attend qu'une balle à hauteur de volée.",
    rule: "Le retour se joue sur celui qui bouge.",
  },
  {
    id: "service-5", theme: "service", title: "Il colle le filet",
    text: "Au retour, le joueur en face de toi est presque contre le filet.",
    me: BACK_R, mate: [2.6, 3], opponents: [[2.8, 15.4], [7.2, 11.2]], ball: [7, 2.8],
    options: [
      { text: "Lob au-dessus de lui", ball: [[7.6, 18.2]], high: true },
      { text: "Frappe basse sur lui", ball: [[7.2, 11.4]] },
      { text: "Balle lente au milieu", ball: [[5, 12]] },
    ],
    why: "Trop près du filet, il ne peut pas reculer à temps. Ton lob le retourne, et c'est vous qui montez.",
    rule: "Joueur collé au filet : passe au-dessus.",
  },
  {
    id: "service-6", theme: "service", title: "Les deux du même côté",
    text: "Le serveur et son partenaire sont du même côté (formation australienne).",
    me: BACK_R, mate: [2.6, 3], opponents: [[2.6, 17.2], [3, 12.6]], ball: [7, 2.8],
    options: [
      { text: "Retour droit devant toi, le long de la ligne", ball: [[8.4, 16.6]] },
      { text: "Retour croisé, comme d'habitude", ball: [[3, 12.8]] },
      { text: "Retour haut au milieu", ball: [[5, 14]], high: true },
    ],
    why: "Le croisé est fermé par le joueur au filet. En face de toi, le couloir est vide et le serveur doit traverser tout le terrain.",
    rule: "Regarde leur placement avant chaque retour.",
  },
  {
    id: "service-7", theme: "service", title: "Deuxième balle",
    text: "Ta première balle est faute.",
    me: [7.4, 2.8], mate: NET_L, opponents: [[2.6, 18], [7.2, 17]], ball: [7.2, 3],
    options: [
      { text: "Plus lente, au corps du relanceur", ball: [[2.8, 15.8]] },
      { text: "La même, aussi forte", ball: [[1.6, 17.4]] },
      { text: "Sur la ligne, pour surprendre", ball: [[0.4, 16.9]] },
    ],
    why: "Une double faute donne le point. Une balle lente au corps se défend très bien, à condition de monter derrière.",
    rule: "Deuxième balle : zéro cadeau.",
  },
  {
    id: "service-8", theme: "service", title: "Point en or",
    text: "Égalité, le prochain point décide du jeu. À vous de choisir qui reçoit.",
    me: BACK_R, mate: BACK_L, opponents: [[2.8, 17.2], [7.2, 12.6]], ball: [2.9, 17],
    options: [
      { text: "Le plus régulier au retour", move: [7.4, 2.2] },
      { text: "Celui qui frappe le plus fort", move: [7.4, 3.4] },
      { text: "Chacun son tour, pour être équitable", move: [6, 2.2] },
    ],
    why: "Ce point se gagne d'abord en remettant la balle. Celui qui fait jouer un coup de plus a l'avantage sur celui qui tente.",
    rule: "Point important : la régularité d'abord.",
  },

  // ---------------------------------------------------------- Jouer à deux
  {
    id: "equipe-1", theme: "equipe", title: "La balle du milieu",
    text: "Vous êtes droitiers, tous les deux au filet. La balle arrive entre vous.",
    me: NET_R, mate: NET_L, opponents: OPP_BACK, ball: [5, 8],
    options: [
      { text: "Le joueur de gauche, en coup droit", ball: [[7.6, 17.6]] },
      { text: "Celui de droite, en revers", ball: [[4, 16.4]] },
      { text: "Le plus proche, on verra", ball: [[5, 14.8]] },
    ],
    why: "À gauche, un droitier a son coup droit au milieu : plus de force, plus d'angle. Décidez-le avant le match, pas pendant le point.",
    rule: "Le milieu appartient au coup droit.",
  },
  {
    id: "equipe-2", theme: "equipe", title: "Ton partenaire est sorti",
    text: "Ton partenaire est parti jouer une balle contre la grille, à gauche.",
    me: NET_R, mate: [0.8, 5.4], opponents: OPP_BACK, ball: [1.2, 5.8],
    options: [
      { text: "Je me décale vers le centre", move: [5.2, 7] },
      { text: "Je reste de mon côté", move: [7.4, 7.4] },
      { text: "Je vais l'aider", move: [2.6, 6] },
    ],
    why: "Son absence ouvre le milieu. En te décalant, tu couvres le plus grand espace le temps qu'il revienne.",
    rule: "Quand l'un sort, l'autre ferme le centre.",
  },
  {
    id: "equipe-3", theme: "equipe", title: "Ton partenaire recule",
    text: "Un lob fait reculer ton partenaire jusqu'au fond. Toi, tu es au filet.",
    me: NET_R, mate: [2.8, 2.4], opponents: OPP_NET, ball: [2.8, 1.8],
    options: [
      { text: "Je recule à sa hauteur", move: [7.3, 2.6] },
      { text: "Je tiens le filet seul", move: [7.3, 7.6] },
      { text: "Je me place au milieu du terrain", move: [6, 5] },
    ],
    why: "Un devant, un derrière : le trou entre vous est immense. Reculez ensemble, vous remonterez ensemble.",
    rule: "Imagine une corde de trois mètres entre vous.",
  },
  {
    id: "equipe-4", theme: "equipe", title: "Lob entre vous deux",
    text: "Le lob tombe au milieu, vous reculez tous les deux.",
    me: [6.4, 5.4], mate: [3.6, 5.4], opponents: OPP_NET, ball: [5, 4],
    options: [
      { text: "Le mieux placé annonce « J'ai ! » tout de suite", move: [5.4, 3.6] },
      { text: "Personne ne parle, le plus rapide joue", move: [6, 4.4] },
      { text: "« À toi ! » au dernier moment", move: [7.6, 4.6] },
    ],
    why: "Une annonce tôt et claire évite la collision et la balle que personne ne joue. Trop tard, elle paralyse ton partenaire.",
    rule: "Parle avant le rebond, pas après.",
  },
  {
    id: "equipe-5", theme: "equipe", title: "Le lob passe ton partenaire",
    text: "Le lob passe au-dessus de ton partenaire, qui ne peut pas l'atteindre.",
    me: NET_R, mate: NET_L, opponents: OPP_NET, ball: [2.4, 3.4],
    options: [
      { text: "Je croise derrière lui, on échange de côté", move: [2.8, 2.6] },
      { text: "Je ne bouge pas, c'est son côté", move: [7.3, 7.4] },
      { text: "On court tous les deux dans le même coin", move: [3.4, 4] },
    ],
    why: "Tu vois la balle et tu as de l'élan, lui doit faire demi-tour. Tu prends la balle, il glisse de ton côté.",
    rule: "Celui qui voit la balle y va, l'autre couvre.",
  },
  {
    id: "equipe-6", theme: "equipe", title: "Balle de set contre vous",
    text: "La balle est jouable, mais pas facile. Tes adversaires sont au filet.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.6],
    options: [
      { text: "Le coup que tu réussis neuf fois sur dix", ball: [[4, 18]], high: true },
      { text: "Le coup gagnant le long de la ligne", ball: [[9.6, 13.6]] },
      { text: "Un coup nouveau, pour les surprendre", ball: [[7.4, 11.1]] },
    ],
    why: "Sous pression, la réussite baisse pour tout le monde. Oblige-les à jouer un coup de plus : ils sont aussi tendus que toi.",
    rule: "Point chaud : ton coup le plus sûr.",
  },
  {
    id: "equipe-7", theme: "equipe", title: "Ton partenaire doute",
    text: "Ton partenaire vient de rater trois balles de suite.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [7.2, 12.8],
    options: [
      { text: "Un mot positif et un plan simple", move: [5.2, 2.2] },
      { text: "Je lui explique son erreur", move: [4, 2.4] },
      { text: "Je joue les balles à sa place", move: [4.4, 3] },
    ],
    why: "Corriger un geste en plein match ajoute du doute. « On lobe et on monte » redonne un repère, et vous rejouez à deux.",
    rule: "Entre les points, deux phrases : un encouragement, un plan.",
  },
  {
    id: "equipe-8", theme: "equipe", title: "Un maillon plus faible",
    text: "L'adversaire de gauche fait bien plus de fautes que l'autre. Le set est serré.",
    me: BACK_R, mate: BACK_L, opponents: OPP_NET, ball: [6.9, 2.8],
    options: [
      { text: "Jouer surtout sur lui, sans se presser", ball: [[2.6, 17.8]], high: true },
      { text: "Alterner, pour rester imprévisible", ball: [[5, 13]] },
      { text: "Jouer sur le plus fort pour le fatiguer", ball: [[7.4, 17.6]], high: true },
    ],
    why: "Au padel, on choisit à qui l'on joue. Une balle régulière sur le joueur en difficulté rapporte plus qu'un coup risqué sur l'autre.",
    rule: "Choisis ta cible avant de choisir ton coup.",
  },
  {
    id: "equipe-9", theme: "equipe", title: "Vous menez largement",
    text: "Vous menez 5-1 et tout passe. Le jeu suivant commence.",
    me: [7.4, 2.8], mate: NET_L, opponents: [[2.6, 18], [7.2, 17]], ball: [7.2, 3],
    options: [
      { text: "On garde exactement le même plan", ball: [[1.2, 15.6]] },
      { text: "On tente les beaux coups", ball: [[3.4, 16.8]] },
      { text: "On lève le pied pour souffler", ball: [[3.2, 14]] },
    ],
    why: "C'est ton plan qui t'a donné cette avance. Le changer maintenant leur offre un jeu, puis de la confiance.",
    rule: "On ne change pas ce qui gagne.",
  },
];

/** Ordre d'affichage des réponses : mélangé, mais toujours le même pour une situation donnée */
export function optionOrder(s: Situation): number[] {
  let seed = [...s.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const order = [0, 1, 2];
  for (let i = 2; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const j = (seed >>> 16) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export const isCorrect = (choice: number) => choice === 0;
