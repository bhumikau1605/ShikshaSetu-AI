import type { Difficulty, Question } from '@/types';
import type { DiagramKind, NodeTone } from '@/stores/visualLabStore';

export interface TopicDiagram {
  title: string;
  kind: DiagramKind;
  nodes: [id: string, label: string, detail: string, tone: NodeTone, x: number, y: number][];
  edges: [from: string, to: string, label?: string][];
}

/** Hand-written study material for the sample documents. It stands in for a real AI service. */
export interface Topic {
  id: string;
  title: string;
  /** Any of these words in a question or passage selects the topic. Longer matches win. */
  keywords: string[];
  sourceId: string;
  page: number;
  levels: Record<Difficulty, string>;
  summary: string;
  example: string;
  followUps: string[];
  cards: [front: string, back: string][];
  questions: Omit<Question, 'id'>[];
  diagram: TopicDiagram;
}

const choice = (prompt: string, answer: string, others: string[], explanation: string): Omit<Question, 'id'> => ({
  kind: 'choice', prompt, answer, options: [answer, ...others], explanation,
});
const boolean = (prompt: string, answer: 'True' | 'False', explanation: string): Omit<Question, 'id'> => ({
  kind: 'boolean', prompt, answer, options: ['True', 'False'], explanation,
});
const short = (prompt: string, answer: string, keywords: string[], explanation: string): Omit<Question, 'id'> => ({
  kind: 'short', prompt, answer, keywords, options: [], explanation,
});

export const TOPICS: Topic[] = [
  {
    id: 'handshake',
    title: 'The three-way handshake',
    keywords: ['handshake', 'syn', 'establishes a reliable connection', 'connection establishment', 'starting sequence numbers', 'three messages', 'transmission control protocol', 'tcp'],
    sourceId: 'src-4',
    page: 2,
    levels: {
      beginner: 'Think of a phone call.\n\n1. You ring and say **"Can you hear me?"**\n2. Your friend answers **"Yes, can you hear me?"**\n3. You reply **"Yes."**\n\nOnly then do you start talking. TCP does the same with three short messages before it sends any data.',
      intermediate: 'TCP opens a connection with three segments:\n\n- **SYN**: the client sends its starting sequence number, `x`.\n- **SYN-ACK**: the server acknowledges with `x + 1` and sends its own number, `y`.\n- **ACK**: the client acknowledges with `y + 1`.\n\nBoth sides now agree on where numbering starts, so they can detect missing or repeated data.',
      advanced: 'The exchange synchronises two independent byte streams. Each side picks an **initial sequence number** that is hard to predict, which makes it difficult for an attacker to forge segments.\n\nThe client moves through `SYN-SENT` to `ESTABLISHED`. The server moves through `SYN-RECEIVED`, where it already holds state. A **SYN flood** abuses this by never sending the final ACK. *SYN cookies* counter it by encoding that state in the server\'s sequence number.',
    },
    summary: '- TCP agrees on starting sequence numbers before sending data.\n- It takes three messages: SYN, SYN-ACK, ACK.\n- Two would not be enough, because the server could not confirm that its number arrived.',
    example: 'You open a website. Before the page can load, your browser and the server exchange SYN, SYN-ACK and ACK. If the round trip takes 40 ms, the first request can leave about 40 ms after you press Enter.',
    followUps: ['Why are three messages needed, not two?', 'How does TCP recover a lost segment?', 'How does TCP compare with UDP?'],
    cards: [
      ['What three messages open a TCP connection?', 'SYN, then SYN-ACK, then ACK.'],
      ['What do both sides agree on during the handshake?', 'Their starting sequence numbers.'],
      ['Why is a two-message handshake not enough?', 'The server could not confirm that the client received its starting number.'],
      ['Which flags does the server set in its reply?', 'SYN and ACK.'],
    ],
    questions: [
      choice('Which message does the client send first?', 'SYN', ['ACK', 'SYN-ACK', 'FIN'], 'The client starts by sending a segment with the SYN flag set.'),
      boolean('Data is sent before the handshake finishes.', 'False', 'Both sides first agree on starting sequence numbers.'),
      choice('The client sends sequence number x. What does the server acknowledge?', 'x + 1', ['x', 'y', 'x - 1'], 'The acknowledgement names the next number expected, so it is x + 1.'),
      short('In one sentence, why does the handshake need a third message?', 'It confirms that the client received the server\'s starting sequence number.', ['server', 'number'], 'Without it, the server cannot know that its own number arrived.'),
    ],
    diagram: {
      title: 'Three-way handshake', kind: 'sequence',
      nodes: [
        ['client', 'Client', 'Starts the connection.', 'main', 0, 0], ['server', 'Server', 'Listens for new connections.', 'main', 460, 0],
        ['syn', 'SYN, seq = x', 'The client shares its starting number, x.', 'step', 200, 110],
        ['synack', 'SYN-ACK, seq = y, ack = x + 1', 'The server confirms x and shares its own number, y.', 'step', 160, 230],
        ['ack', 'ACK, ack = y + 1', 'The client confirms y. Data can now flow.', 'step', 190, 350],
      ],
      edges: [['client', 'syn', 'sends'], ['syn', 'server'], ['server', 'synack', 'replies'], ['synack', 'client'], ['client', 'ack', 'confirms'], ['ack', 'server']],
    },
  },
  {
    id: 'reliability',
    title: 'Reliable delivery',
    keywords: ['sequence numbers let', 'lost segment', 'acknowledgement', 'retransmi', 'reliable delivery', 'reliab', 'receive window', 'flow control', 'congestion', 'recover a lost'],
    sourceId: 'src-4',
    page: 3,
    levels: {
      beginner: 'Imagine posting a book one page at a time. You **number every page**. Your friend tells you which pages arrived. If page 7 goes missing, you simply send page 7 again.',
      intermediate: 'TCP numbers every byte. The receiver sends **acknowledgements** for what has arrived.\n\n- Out of order? It uses the numbers to rearrange.\n- Missing? The sender hears nothing in time and **sends it again**.\n- Repeated? The number has been seen, so it is dropped.\n\n**Flow control** protects the receiver. **Congestion control** protects the network.',
      advanced: 'Loss is detected by a **retransmission timeout** or by **three duplicate ACKs**, which trigger fast retransmit. The timeout adapts to the measured round-trip time and its variation.\n\nThe sender may have at most `min(rwnd, cwnd)` bytes in flight: `rwnd` is advertised by the receiver, and `cwnd` is the sender\'s own estimate of what the network can carry.',
    },
    summary: '- Sequence numbers put data in order and reveal gaps and duplicates.\n- Unacknowledged data is sent again.\n- The receive window protects the receiver; congestion control protects the network.',
    example: 'You download a 10 MB file and segment 512 is lost. TCP resends only what is missing, and the app still receives a complete file.',
    followUps: ['What is the difference between flow control and congestion control?', 'What is the three-way handshake?', 'How does TCP compare with UDP?'],
    cards: [
      ['What three things do sequence numbers make possible?', 'Reordering segments, spotting missing ones and discarding duplicates.'],
      ['What happens when an acknowledgement does not arrive in time?', 'The sender sends the segment again.'],
      ['What does flow control protect?', 'A slow receiver.'],
      ['What does congestion control protect?', 'The network.'],
    ],
    questions: [
      choice('What tells the sender how much the receiver can accept?', 'The receive window', ['The port number', 'The SYN flag', 'The checksum'], 'The receiver advertises its window to avoid being overwhelmed.'),
      boolean('Congestion control protects the receiver.', 'False', 'It protects the network. Flow control protects the receiver.'),
      short('What does the sender do when a segment is not acknowledged in time?', 'It sends the segment again.', ['again|resend|retransmit|resends|retransmits'], 'This is called retransmission.'),
    ],
    diagram: {
      title: 'How TCP recovers lost data', kind: 'flowchart',
      nodes: [
        ['send', 'Send a segment', 'The sender starts a timer.', 'main', 200, 0], ['wait', 'ACK in time?', 'The sender waits for an acknowledgement.', 'note', 200, 120],
        ['next', 'Send the next one', 'The data arrived safely.', 'step', 400, 240], ['again', 'Send it again', 'No acknowledgement means it may be lost.', 'step', 0, 240],
      ],
      edges: [['send', 'wait'], ['wait', 'next', 'yes'], ['wait', 'again', 'no'], ['again', 'wait', 'new timer']],
    },
  },
  {
    id: 'udp',
    title: 'TCP and UDP compared',
    keywords: ['udp', 'datagram', 'compare with udp', 'tcp and udp', 'tcp or udp', 'connectionless'],
    sourceId: 'src-4',
    page: 4,
    levels: {
      beginner: '**TCP** is like a tracked parcel: slower to set up, but you know it arrived.\n\n**UDP** is like calling out across a room: instant, but some words may be missed.',
      intermediate: 'UDP sends each datagram on its own, with no connection, no acknowledgements and no ordering. That saves time and header space.\n\nUse **TCP** when every byte matters, such as files and web pages. Use **UDP** when being late is worse than being lost, such as live audio.',
      advanced: 'A UDP header is 8 bytes. A TCP header is at least 20. UDP avoids the handshake and **head-of-line blocking**, where one lost segment holds up everything behind it.\n\nProtocols can build reliability on top of UDP. **QUIC**, which carries HTTP/3, does this and keeps its streams independent.',
    },
    summary: '- UDP has no connection and no guarantee of delivery or order.\n- TCP suits files, email and web pages.\n- UDP suits live audio and games.',
    example: 'On a video call, a lost packet causes a brief glitch. Resending it would make the picture arrive late, so UDP is the better fit.',
    followUps: ['What is the three-way handshake?', 'How does TCP recover a lost segment?'],
    cards: [
      ['Does UDP guarantee delivery or order?', 'No, neither.'],
      ['When is UDP a better choice than TCP?', 'When a late packet is worse than a lost one, such as live audio or games.'],
      ['Name two uses that suit TCP.', 'File transfer, email or web pages.'],
    ],
    questions: [
      choice('Which use suits UDP best?', 'A live voice call', ['Sending an email', 'Downloading a file', 'Loading a web page'], 'In a live call, late data is useless, so low delay matters more.'),
      boolean('UDP sets up a connection before sending.', 'False', 'UDP sends datagrams straight away.'),
    ],
    diagram: {
      title: 'TCP or UDP?', kind: 'comparison',
      nodes: [
        ['q', 'Transport protocols', 'Both deliver data to the right program.', 'main', 230, 0], ['tcp', 'TCP', 'Connection first, then ordered delivery.', 'step', 40, 120], ['udp', 'UDP', 'Sends straight away, with no guarantees.', 'step', 430, 120],
        ['t1', 'Every byte arrives', 'Lost data is sent again.', 'detail', 0, 240], ['t2', 'Files, email, web', 'Missing data would break them.', 'detail', 60, 340],
        ['u1', 'Low delay', 'No handshake and no waiting.', 'detail', 420, 240], ['u2', 'Calls and games', 'Late data is no use.', 'detail', 460, 340],
      ],
      edges: [['q', 'tcp'], ['q', 'udp'], ['tcp', 't1'], ['t1', 't2', 'good for'], ['udp', 'u1'], ['u1', 'u2', 'good for']],
    },
  },
  {
    id: 'membrane',
    title: 'The cell membrane',
    keywords: ['membrane', 'phospholipid', 'boundary between', 'enters and leaves'],
    sourceId: 'src-1',
    page: 1,
    levels: {
      beginner: 'The membrane is like a **security gate** around the cell. It keeps the inside in, and lets only the right things through.',
      intermediate: 'The membrane is a thin, flexible layer around the cell. Small uncharged molecules such as oxygen slip through. Others need **proteins** that act as channels or pumps.',
      advanced: 'The **fluid mosaic model** describes a phospholipid bilayer with mobile proteins. Its hydrophobic core blocks ions and large polar molecules, so transport proteins set both what crosses and how fast.',
    },
    summary: '- The membrane separates the cell from its surroundings.\n- It is flexible and selective.\n- Proteins help some molecules cross.',
    example: 'Oxygen passes straight into a muscle cell. Glucose is too large and polar, so it needs a transport protein.',
    followUps: ['What do mitochondria do?', 'Give me an example of transport across the membrane'],
    cards: [
      ['What does the cell membrane do?', 'It separates the cell from its environment and controls what enters and leaves.'],
      ['How do large or charged molecules cross the membrane?', 'Through transport proteins, such as channels and pumps.'],
    ],
    questions: [
      choice('What does the cell membrane control?', 'What enters and leaves the cell', ['How DNA is copied', 'The shape of proteins', 'The colour of the cell'], 'It is a selective boundary.'),
      boolean('The cell membrane is rigid.', 'False', 'Its structure is flexible.'),
    ],
    diagram: {
      title: 'Crossing the membrane', kind: 'concept',
      nodes: [
        ['m', 'Cell membrane', 'A flexible, selective boundary.', 'main', 220, 140], ['o', 'Oxygen', 'Small and uncharged, so it passes straight through.', 'step', 0, 20],
        ['g', 'Glucose', 'Needs a transport protein.', 'step', 460, 20], ['p', 'Proteins', 'Act as channels and pumps.', 'detail', 460, 270], ['c', 'Inside of the cell', 'Kept different from the outside.', 'detail', 0, 270],
      ],
      edges: [['o', 'm', 'passes through'], ['g', 'p', 'is carried by'], ['m', 'p', 'contains'], ['m', 'c', 'protects']],
    },
  },
  {
    id: 'mitochondria',
    title: 'Mitochondria and energy',
    keywords: ['mitochondri', 'atp', 'usable energy', 'organelle'],
    sourceId: 'src-1',
    page: 2,
    levels: {
      beginner: 'Food is like a large banknote. Mitochondria change it into **coins** that any part of the cell can spend. Those coins are called ATP.',
      intermediate: 'Mitochondria use oxygen to break down products of glucose. Part of the released energy is stored in **ATP**, which powers work around the cell.',
      advanced: 'Electron transport pumps protons across the inner membrane. As they flow back through **ATP synthase**, the gradient drives ADP and phosphate to form ATP. This is *chemiosmosis*.',
    },
    summary: '- Mitochondria release usable energy from nutrients.\n- Part of it is stored in ATP.\n- The cell spends ATP on its work.',
    example: 'Heart muscle works without rest, so its cells are packed with mitochondria.',
    followUps: ['What does the cell membrane do?', 'Why do muscle cells have many mitochondria?'],
    cards: [
      ['What do mitochondria do?', 'They release usable energy from nutrients and store part of it in ATP.'],
      ['What is ATP used for?', 'It powers work around the cell.'],
    ],
    questions: [
      choice('In which molecule do mitochondria store energy?', 'ATP', ['DNA', 'Glucose', 'Oxygen'], 'ATP is the form of energy that the cell can spend.'),
      short('Name the organelle that releases energy from nutrients.', 'The mitochondrion', ['mitochondri'], 'Mitochondria do this in most of our cells.'),
    ],
    diagram: {
      title: 'From food to ATP', kind: 'process',
      nodes: [
        ['f', 'Glucose', 'Comes from food.', 'main', 0, 100], ['m', 'Mitochondrion', 'Uses oxygen to release energy.', 'step', 230, 100], ['a', 'ATP', 'Stores energy in a form the cell can spend.', 'step', 460, 100], ['w', 'Work in the cell', 'Movement, transport and building.', 'detail', 690, 100],
      ],
      edges: [['f', 'm', 'broken down in'], ['m', 'a', 'makes'], ['a', 'w', 'powers']],
    },
  },
  {
    id: 'search',
    title: 'Binary search',
    keywords: ['binary search', 'linear search', 'halves', 'sorted data'],
    sourceId: 'src-6',
    page: 1,
    levels: {
      beginner: 'Think of finding a word in a dictionary. You open the middle, see that your word comes later, and **ignore the whole first half**. Repeat until you find it.',
      intermediate: 'Compare the target with the middle item. If it is smaller, keep the left half; if larger, keep the right. Each step halves the range, so it takes **O(log n)** comparisons. The data must be **sorted**.',
      advanced: 'The loop invariant is that the target, if present, lies in `[lo, hi]`. Compute the middle as `lo + (hi - lo) / 2` to avoid integer overflow. The same idea finds the first position where any **monotonic predicate** becomes true.',
    },
    summary: '- Binary search needs sorted data.\n- It halves the range at each step.\n- One million items take about twenty comparisons.',
    example: '```\nfind 23 in [4, 8, 15, 16, 23, 42]\nmiddle 15 -> go right\nmiddle 23 -> found\n```',
    followUps: ['How does merge sort work?', 'Why must the data be sorted?'],
    cards: [
      ['What must be true before you can use binary search?', 'The data must be sorted.'],
      ['How many comparisons does binary search need for one million items?', 'About twenty.'],
    ],
    questions: [
      choice('What is the time complexity of binary search?', 'O(log n)', ['O(n)', 'O(n log n)', 'O(1)'], 'Each comparison halves the remaining range.'),
      boolean('Binary search works on unsorted data.', 'False', 'It relies on order to discard half the range.'),
    ],
    diagram: {
      title: 'Binary search', kind: 'flowchart',
      nodes: [
        ['s', 'Look at the middle item', 'Start with the whole sorted list.', 'main', 200, 0], ['q', 'Is it the target?', 'Compare the two values.', 'note', 200, 120], ['d', 'Found', 'Stop here.', 'step', 440, 240], ['h', 'Keep one half', 'Drop the half that cannot contain it.', 'step', 0, 240],
      ],
      edges: [['s', 'q'], ['q', 'd', 'yes'], ['q', 'h', 'no'], ['h', 's', 'repeat']],
    },
  },
  {
    id: 'sorting',
    title: 'Merge sort and quicksort',
    keywords: ['merge sort', 'quicksort', 'pivot', 'sorting'],
    sourceId: 'src-6',
    page: 2,
    levels: {
      beginner: '**Merge sort** splits a pile of cards until each pile has one card, then combines the piles in order.\n\n**Quicksort** picks one card and puts smaller cards on its left and larger ones on its right, then repeats.',
      intermediate: 'Both divide the problem. Merge sort always takes **O(n log n)** but needs extra memory. Quicksort works in place and is usually faster, but a poor pivot can slow it to **O(n²)**.',
      advanced: 'Merge sort is **stable** and reads data in sequence, which suits linked lists and external sorting. Quicksort uses the cache well. Choosing a random pivot makes the quadratic case unlikely, and *introsort* switches to heapsort if recursion gets too deep.',
    },
    summary: '- Merge sort takes O(n log n) in every case.\n- Quicksort is usually fast.\n- A poor pivot can slow quicksort to O(n²).',
    example: '```\n[5, 2, 9, 1]\nsplit  -> [5, 2] [9, 1]\nsort   -> [2, 5] [1, 9]\nmerge  -> [1, 2, 5, 9]\n```',
    followUps: ['How does binary search work?', 'When would you choose merge sort?'],
    cards: [
      ['What is the time complexity of merge sort?', 'O(n log n) in every case.'],
      ['What can make quicksort slow?', 'A poor choice of pivot.'],
    ],
    questions: [
      choice('Which algorithm always takes O(n log n)?', 'Merge sort', ['Quicksort', 'Linear search', 'Binary search'], 'Quicksort can fall to O(n²) with a poor pivot.'),
      boolean('Quicksort places larger items before the pivot.', 'False', 'Smaller items go before it and larger items after it.'),
    ],
    diagram: {
      title: 'Merge sort', kind: 'process',
      nodes: [
        ['l', '5 2 9 1', 'The unsorted list.', 'main', 0, 110], ['a', '5 2', 'First half.', 'step', 220, 30], ['b', '9 1', 'Second half.', 'step', 220, 190], ['c', '2 5', 'First half, sorted.', 'step', 430, 30], ['d', '1 9', 'Second half, sorted.', 'step', 430, 190], ['e', '1 2 5 9', 'Merged in order.', 'main', 650, 110],
      ],
      edges: [['l', 'a', 'split'], ['l', 'b', 'split'], ['a', 'c', 'sort'], ['b', 'd', 'sort'], ['c', 'e', 'merge'], ['d', 'e', 'merge']],
    },
  },
  {
    id: 'industrial',
    title: 'The Industrial Revolution',
    keywords: ['industrial', 'steam', 'factory', 'factories', 'watt', 'railway', 'cities'],
    sourceId: 'src-3',
    page: 1,
    levels: {
      beginner: 'People used to make things by hand at home. Then **machines** arrived, and work moved into big factories. More goods were made, faster and more cheaply.',
      intermediate: 'It began in Britain in the late 1700s. **Steam power** let factories be built away from rivers. Watt\'s separate condenser cut fuel use, and railways joined regional markets.',
      advanced: 'Historians debate why Britain led. Explanations include **cheap coal and high wages**, which rewarded labour-saving machines, along with access to markets and capital, and a culture of practical science. Gains in living standards were uneven and slow to arrive.',
    },
    summary: '- It began in Britain in the late eighteenth century.\n- Production moved from homes to factories.\n- Steam power and railways changed where people worked and traded.',
    example: 'A water-powered mill had to sit beside a river. With a steam engine, it could be built in a city, close to workers and railways.',
    followUps: ['How did cities change?', 'Why was Watt\'s engine important?'],
    cards: [
      ['Where did the Industrial Revolution begin?', 'In Britain.'],
      ['How did Watt improve the steam engine?', 'He added a separate condenser, which wasted far less fuel.'],
    ],
    questions: [
      choice('What did steam power free factories from?', 'Needing to be beside a river', ['Needing workers', 'Paying taxes', 'Using machines'], 'Water-powered mills had to sit beside flowing water.'),
      boolean('The Industrial Revolution began in Britain.', 'True', 'It began there in the second half of the eighteenth century.'),
    ],
    diagram: {
      title: 'Industrial change', kind: 'timeline',
      nodes: [
        ['a', 'Work at home', 'Goods are made by hand in small workshops.', 'main', 0, 100], ['b', 'Water-powered mills', 'Machines need a river.', 'step', 230, 100], ['c', 'Steam engines', 'Factories can be built anywhere with coal.', 'step', 460, 100], ['d', 'Railways', 'Regional markets join up.', 'step', 690, 100],
      ],
      edges: [['a', 'b'], ['b', 'c'], ['c', 'd']],
    },
  },
];

export const topicById = (id: string | undefined) => TOPICS.find((topic) => topic.id === id);

/** Finds the topic whose longest keyword appears in the text. */
export function findTopic(text: string): Topic | undefined {
  const haystack = text.toLowerCase().replace(/\s+/g, ' ');
  let best: { topic: Topic; length: number } | undefined;
  for (const topic of TOPICS) {
    for (const word of topic.keywords) {
      const found = word.length <= 4 ? new RegExp(`\\b${word}\\b`).test(haystack) : haystack.includes(word);
      if (found && word.length > (best?.length ?? 0)) best = { topic, length: word.length };
    }
  }
  return best?.topic;
}
