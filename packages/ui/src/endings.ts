// One ending per number of the simulator (packages/simulator/src/scenarios.ts). The site build fails if the two lists differ.
// The home page draws them big on its dial, the simulator small on its outcome tiles: the same line in both.
export interface Ending {
  tone: 'success' | 'danger' | 'pending';
  /** At most 16 characters: a name stays on one line beside its drawing and digits, even on a 360px phone. */
  title: string;
  text: string;
  /** What your server receives. */
  event: string;
  /** Paths on 1138 units, from the last stop at 703 to the edge. */
  line: string[];
  /** Dotted: what nobody can see, or a path that is cut. */
  unseen?: string[];
  stops?: string[];
  /** On a phone the drawing runs down the middle of the screen: these ones sit on both sides of it. */
  tall?: Pick<Ending, 'line' | 'stops'>;
}

/** How a screen reader says the outcome after the title: the shape and the colour are not read out. */
const SAYS: Record<Ending['tone'], string> = { success: 'Paid.', danger: 'Fails.', pending: 'Waits.' };

/** The name of an ending for its tile: "0007, The limit is reached. Fails." */
export const endingLabel = (suffix: string) => `${suffix}, ${ENDINGS[suffix]!.title} ${SAYS[ENDINGS[suffix]!.tone]}`;

export const ENDINGS: Readonly<Record<string, Ending>> = {
  '0000': {
    tone: 'success',
    title: 'Customer pays.',
    text: 'It arrives after a few seconds.',
    event: 'payment.succeeded',
    line: ['M703 7H1131'],
    stops: ['1131 7'],
  },
  '0001': {
    tone: 'danger',
    title: 'Not enough money.',
    text: 'The balance is too low. Nothing is taken.',
    event: 'payment.failed · insufficient_funds',
    line: ['M703 7H775A68 68 0 0 1 843 75V111'],
    stops: ['843 111'],
  },
  '0002': {
    tone: 'danger',
    title: 'Customer says no.',
    text: 'They refuse, or type a wrong PIN.',
    event: 'payment.failed · rejected_by_user',
    line: ['M703 7H883A30 30 0 0 1 883 67H775'],
    stops: ['775 67'],
  },
  '0003': {
    tone: 'pending',
    title: 'Nobody answers.',
    text: 'The phone rings in a pocket until time runs out.',
    event: 'payment.expired',
    line: ['M703 7H868'],
    unseen: ['M885 7H1120'],
    stops: ['868 7'],
  },
  '0004': {
    tone: 'success',
    title: 'Fails, then pays.',
    text: 'Passerelle tries again, and the payment goes through.',
    event: 'payment.succeeded',
    line: ['M703 7H735C765 7 755 72 785 72S805 7 835 7H865C895 7 885 72 915 72S935 7 965 7H1131'],
    stops: ['1131 7'],
    tall: { line: ['M703 7H735C765 7 755 59 785 59S805 7 835 7H865C895 7 885 -45 915 -45S935 7 965 7H1131'], stops: ['1131 7'] },
  },
  '0005': {
    tone: 'success',
    title: 'Webhook twice.',
    text: 'Check that you deliver the order only once.',
    event: 'payment.succeeded × 2',
    line: ['M703 7H1131', 'M703 7H837C910 7 890 61 963 61H1131'],
    stops: ['1131 7', '1131 61'],
    tall: { line: ['M703 7H775C848 7 828 48 901 48H1131', 'M703 7H775C848 7 828 -34 901 -34H1131'], stops: ['1131 48', '1131 -34'] },
  },
  '0006': {
    tone: 'danger',
    title: 'No wallet.',
    text: 'It fails at once.',
    event: 'payment.failed · invalid_account',
    line: ['M703 7H735'],
    stops: ['735 7'],
    tall: { line: ['M703 7H757'], stops: ['757 7'] },
  },
  '0007': {
    tone: 'danger',
    title: 'Limit reached.',
    text: 'Per day, or per transaction.',
    event: 'payment.failed · limit_exceeded',
    line: ['M703 7H917', 'M917 7V41'],
    tall: { line: ['M703 7H917', 'M917 -27V41'] },
  },
  '0008': {
    tone: 'success',
    title: 'Slow network.',
    text: 'It goes through, after a long wait.',
    event: 'payment.succeeded',
    line: ['M703 7C730 7 730 61 757 61S784 7 811 7S838 61 865 61S892 7 919 7S946 61 973 61S1000 7 1027 7S1054 61 1081 61S1104 7 1131 7'],
    stops: ['1131 7'],
    tall: { line: ['M703 7C730 7 730 34 757 34S784 -20 811 -20S838 34 865 34S892 -20 919 -20S946 34 973 34S1000 -20 1027 -20S1054 34 1081 34S1104 7 1131 7'], stops: ['1131 7'] },
  },
  '0009': {
    tone: 'pending',
    title: 'You decide.',
    text: 'It waits until you approve or decline it in the dashboard.',
    event: 'pending',
    line: ['M703 7H868', 'M966 7H1131'],
    stops: ['868 7', '966 7'],
  },
  '0010': {
    tone: 'success',
    title: 'Answer lost.',
    text: 'The operator got the request. Passerelle finds it again.',
    event: 'payment.succeeded',
    line: ['M703 7H855', 'M917 7H1131'],
    unseen: ['M872 7H900'],
    stops: ['1131 7'],
  },
  '0011': {
    tone: 'danger',
    title: 'Operator down.',
    text: 'It cannot be reached, even after the retries.',
    event: '502 · operator_error',
    line: [],
    // No arrival dot: the request never gets there, and a dot at the end would read as paid.
    unseen: ['M720 7H1120'],
  },
  '0012': {
    tone: 'success',
    title: 'Status goes dark.',
    text: 'For 8 seconds nobody knows. Then the payment is confirmed.',
    event: 'payment.succeeded',
    line: ['M703 7C770 7 757 75 824 75', 'M1010 75C1077 75 1064 7 1131 7'],
    unseen: ['M841 75H1000'],
    stops: ['1131 7'],
  },
  '0013': {
    tone: 'success',
    title: 'Late webhook.',
    text: 'The payment is done. You hear about it 15 seconds later.',
    event: 'payment.succeeded',
    line: ['M703 7H1000A34 34 0 1 1 999.9 7H1131'],
    stops: ['1131 7'],
  },
};
