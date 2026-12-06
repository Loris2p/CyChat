import { Channel, Message, Role, Server, User } from '../models/chat.models';

//Fabrique un identifiant de la forme d'un UUID à partir d'un entier.
const id = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

// ---------------------------------------------------------------------------
// Utilisateurs 
// ---------------------------------------------------------------------------
export const ANA: User = { id: id(1), pseudo: 'ana', avatarUrl: null, createdAt: '2026-11-20T09:00:00Z' };
export const TOM: User = { id: id(2), pseudo: 'tom', avatarUrl: null, createdAt: '2026-11-20T09:05:00Z' };
export const LEA: User = { id: id(3), pseudo: 'lea', avatarUrl: null, createdAt: '2026-11-21T10:00:00Z' };
export const SAM: User = { id: id(4), pseudo: 'sam', avatarUrl: null, createdAt: '2026-11-22T11:30:00Z' };
export const ZOE: User = { id: id(5), pseudo: 'zoe', avatarUrl: null, createdAt: '2026-11-23T08:15:00Z' };

export const USERS: User[] = [ANA, TOM, LEA, SAM, ZOE];
export const CURRENT_USER: User = ANA;

// ---------------------------------------------------------------------------
// Serveurs 
// ---------------------------------------------------------------------------
const SG_ID = id(101);
const CC_ID = id(102);
const RS_ID = id(103);

export const SERVERS: Server[] = [
  { id: SG_ID, name: 'Study Group', myRole: 'ADMIN', createdAt: '2026-11-24T08:00:00Z' },
  { id: CC_ID, name: 'Cloud Computing', myRole: 'MEMBER', createdAt: '2026-11-25T08:00:00Z' },
  { id: RS_ID, name: 'Rust Study', myRole: 'MEMBER', createdAt: '2026-11-26T08:00:00Z' },
];

// ---------------------------------------------------------------------------
// Salons
// ---------------------------------------------------------------------------
export const SG_GENERAL = id(201);
export const SG_PROJECT = id(202);
export const SG_RANDOM = id(203);
export const SG_HELP = id(204);
const CC_GENERAL = id(205);
const CC_DEVOPS = id(206);
const RS_GENERAL = id(207);

export const CHANNELS: Channel[] = [
  { id: SG_GENERAL, serverId: SG_ID, name: 'general', createdAt: '2026-11-24T08:00:00Z' },
  { id: SG_PROJECT, serverId: SG_ID, name: 'project', createdAt: '2026-11-24T08:05:00Z' },
  { id: SG_RANDOM, serverId: SG_ID, name: 'random', createdAt: '2026-11-24T08:10:00Z' },
  { id: SG_HELP, serverId: SG_ID, name: 'help', createdAt: '2026-11-24T08:15:00Z' },
  { id: CC_GENERAL, serverId: CC_ID, name: 'general', createdAt: '2026-11-25T08:00:00Z' },
  { id: CC_DEVOPS, serverId: CC_ID, name: 'devops', createdAt: '2026-11-25T08:05:00Z' },
  { id: RS_GENERAL, serverId: RS_ID, name: 'general', createdAt: '2026-11-26T08:00:00Z' },
];

// ---------------------------------------------------------------------------
// Membres et présence, par serveur
// ---------------------------------------------------------------------------
export interface MembershipSeed {
  userId: string;
  role: Role;
  joinedAt: string;
}

export const MEMBERSHIPS: Record<string, MembershipSeed[]> = {
  [SG_ID]: [
    { userId: ANA.id, role: 'ADMIN', joinedAt: '2026-11-24T08:00:00Z' },
    { userId: TOM.id, role: 'MEMBER', joinedAt: '2026-11-24T09:00:00Z' },
    { userId: LEA.id, role: 'MEMBER', joinedAt: '2026-11-24T09:30:00Z' },
    { userId: SAM.id, role: 'MEMBER', joinedAt: '2026-11-25T10:00:00Z' },
    { userId: ZOE.id, role: 'MEMBER', joinedAt: '2026-11-25T11:00:00Z' },
  ],
  [CC_ID]: [
    { userId: ANA.id, role: 'MEMBER', joinedAt: '2026-11-25T09:00:00Z' },
    { userId: SAM.id, role: 'ADMIN', joinedAt: '2026-11-25T08:00:00Z' },
    { userId: TOM.id, role: 'MEMBER', joinedAt: '2026-11-25T09:30:00Z' },
  ],
  [RS_ID]: [
    { userId: ANA.id, role: 'MEMBER', joinedAt: '2026-11-26T09:00:00Z' },
    { userId: LEA.id, role: 'ADMIN', joinedAt: '2026-11-26T08:00:00Z' },
  ],
};

export const ONLINE_USER_IDS: Record<string, string[]> = {
  [SG_ID]: [ANA.id, TOM.id, LEA.id],
  [CC_ID]: [ANA.id, SAM.id],
  [RS_ID]: [ANA.id],
};

const OSS_ID = id(104);
const OSS_GENERAL = id(208);
const OSS_IDEAS = id(209);

export interface JoinableServerSeed {
  code: string;
  server: Server;
  channels: Channel[];
  memberships: MembershipSeed[];
  onlineUserIds: string[];
}

export const JOINABLE_SERVERS: JoinableServerSeed[] = [
  {
    code: 'OSS2026',
    server: { id: OSS_ID, name: 'Open Source Club', myRole: 'MEMBER', createdAt: '2026-11-27T08:00:00Z' },
    channels: [
      { id: OSS_GENERAL, serverId: OSS_ID, name: 'general', createdAt: '2026-11-27T08:00:00Z' },
      { id: OSS_IDEAS, serverId: OSS_ID, name: 'ideas', createdAt: '2026-11-27T08:05:00Z' },
    ],
    memberships: [
      { userId: SAM.id, role: 'ADMIN', joinedAt: '2026-11-27T08:00:00Z' },
      { userId: ZOE.id, role: 'MEMBER', joinedAt: '2026-11-27T09:00:00Z' },
      { userId: ANA.id, role: 'MEMBER', joinedAt: '2026-12-02T12:00:00Z' },
    ],
    onlineUserIds: [SAM.id, ANA.id],
  },
];

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------
let nextMessageId = 1000;

interface Seed {
  author: User;
  content: string;
  at: string;
}

function messagesFor(channelId: string, seeds: Seed[]): Message[] {
  return seeds.map((s) => ({
    id: id(nextMessageId++),
    channelId,
    authorId: s.author.id,
    content: s.content,
    createdAt: s.at,
  }));
}

function conversation(start: string, count: number, stepMinutes: number, texts: string[]): Seed[] {
  const authors = [ANA, TOM, LEA, SAM, ZOE];
  const t0 = Date.parse(start);
  return Array.from({ length: count }, (_, i) => ({
    author: authors[(i * 3 + (i >> 2)) % authors.length],
    content: texts[i % texts.length],
    at: new Date(t0 + i * stepMinutes * 60_000).toISOString(),
  }));
}

const PROJECT_TEXTS = [
  "On commence par le schéma d'architecture ?",
  'Oui, et on écrit les ADR en parallèle.',
  "J'ai relu le contrat d'API, il manque la pagination sur les membres.",
  'Bonne remarque, je le note.',
  'Qui prend la page de connexion ?',
  "Je m'en occupe cet après-midi.",
  "Pensez à vérifier les contrastes dans le thème sombre : le texte atténué est limite sur la surface.",
  "Ok ! Et pour le fil de messages, on charge l'historique par le haut avec le curseur.",
  '👍',
  "Petit rappel : les commits en Conventional Commits, et pas de secrets dans le dépôt.",
];

const SG_PROJECT_MESSAGES: Message[] = messagesFor(SG_PROJECT, [
  ...conversation('2026-12-01T13:00:00Z', 64, 7, PROJECT_TEXTS),
  {
    author: SAM,
    at: '2026-12-02T09:40:00Z',
    content:
      "Pour la présentation orale, je propose de répartir ainsi : l'architecture d'ensemble, puis les choix de bases de données et leurs limites, puis l'authentification avec Firebase, puis le temps réel avec SSE et la reprise après coupure, puis la démonstration de bout en bout, et enfin les fonctionnalités seulement documentées et la façon dont une autre équipe pourrait les reprendre sans nous.",
  },
  {
    author: ZOE,
    at: '2026-12-02T09:50:00Z',
    content: 'https://example.com/un/tres/long/lien/sans/espaces/qui/ne/rentre/pas/dans/la/colonne/et/doit/passer/a/la/ligne',
  },
  { author: ANA, at: '2026-12-02T10:02:00Z', content: 'Demo at 3 pm?' },
  { author: TOM, at: '2026-12-02T10:03:00Z', content: 'Works for me' },
  { author: LEA, at: '2026-12-02T10:03:30Z', content: "Me too, I'll bring the slides" },
  { author: ANA, at: '2026-12-02T10:04:00Z', content: 'See you there' },
]);

export const MESSAGES: Message[] = [
  ...messagesFor(SG_GENERAL, [
    { author: ANA, at: '2026-11-30T08:00:00Z', content: 'Bienvenue dans le groupe !' },
    { author: TOM, at: '2026-11-30T08:02:00Z', content: 'Merci, content de vous retrouver.' },
    { author: LEA, at: '2026-11-30T08:05:00Z', content: 'Quelqu\'un a le lien vers le sujet ?' },
    { author: SAM, at: '2026-11-30T08:06:00Z', content: 'Il est dans le dépôt, dossier docs.' },
    { author: ZOE, at: '2026-11-30T08:10:00Z', content: 'Merci sam.' },
    { author: ANA, at: '2026-11-30T08:12:00Z', content: 'Réunion demain à 14h.' },
  ]),
  ...SG_PROJECT_MESSAGES,
  ...messagesFor(SG_RANDOM, [
    { author: TOM, at: '2026-12-01T18:00:00Z', content: 'Quelqu\'un a vu le match hier ?' },
    { author: LEA, at: '2026-12-01T18:03:00Z', content: 'Oui, quelle fin !' },
    { author: ZOE, at: '2026-12-01T18:04:00Z', content: '😂' },
  ]),
  ...messagesFor(CC_GENERAL, [
    { author: SAM, at: '2026-12-01T09:00:00Z', content: 'TP Terraform : quelqu\'un a réussi le déploiement ?' },
    { author: ANA, at: '2026-12-01T09:10:00Z', content: 'Oui, il fallait relancer le conteneur.' },
    { author: TOM, at: '2026-12-01T09:12:00Z', content: 'Merci, ça débloque.' },
    { author: SAM, at: '2026-12-01T09:20:00Z', content: 'Parfait.' },
    { author: ANA, at: '2026-12-01T09:25:00Z', content: 'Je mets la correction dans le dépôt.' },
  ]),
  ...messagesFor(CC_DEVOPS, [
    { author: SAM, at: '2026-12-02T08:00:00Z', content: 'Pipeline vert sur main.' },
    { author: TOM, at: '2026-12-02T08:05:00Z', content: 'Nickel.' },
    { author: ANA, at: '2026-12-02T08:07:00Z', content: 'On déploie quand ?' },
  ]),
  ...messagesFor(RS_GENERAL, [
    { author: LEA, at: '2026-12-02T07:30:00Z', content: 'Le projet Rust est à rendre fin février.' },
    { author: ANA, at: '2026-12-02T07:35:00Z', content: 'Je commence par le Puissance 4.' },
    { author: LEA, at: '2026-12-02T07:40:00Z', content: 'Bonne idée.' },
  ]),
    ...messagesFor(OSS_GENERAL, [
    { author: SAM, at: '2026-12-01T16:00:00Z', content: 'Bienvenue au club !' },
    { author: ZOE, at: '2026-12-01T16:05:00Z', content: 'Premier atelier jeudi.' },
  ]),
  ...messagesFor(OSS_IDEAS, [{ author: ZOE, at: '2026-12-01T17:00:00Z', content: "Des idées d'issues pour débutants ?" }]),
];