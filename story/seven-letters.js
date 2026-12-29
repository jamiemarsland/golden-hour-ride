// Seven letters: the story told along the short Highland road (?journey=seven-letters).
// at: metres along the road where it may begin. who: whose voice. letter: which of the seven it is (the rest are Eilidh, talking to the rider).
// cue: a sight the land shows while it is told, and how far through (0 to 1). Each piece is told once; the letters can then be read again.
export const voiced = true;       // there is a recording of every piece in assets/story/<id>.mp3 (made in ElevenLabs)
// when each caption line is spoken in its recording (seconds). A recording made again needs its line here made again too.
export const times = {
  e1: [0, 4.2, 11.2, 20.3, 27, 29.9, 32.7],
  l1: [0, 2.5, 7.1, 12.1, 16.9, 22.5, 31.1, 37.6, 41.9, 45.7, 53.5, 57.6, 61.1],
  e2: [0, 5.8],
  l2: [0, 2.4, 6.5, 12.9, 20.4, 29.2, 33, 36.5, 42, 45.3, 47.9],
  l3: [0, 3, 12.2, 18.2, 21.1, 28.6, 30.7, 38, 44, 49.6, 55.7, 60.3],
  e3: [0, 4.5],
  l4: [0, 3.3, 6.4, 13.6, 16.4, 25.8, 32.6, 36.6, 43.1, 51.2, 56.9, 59.4, 61.7, 65.8, 68.3],
  l5: [0, 3.4, 6.1, 13.4, 19.4, 22.1, 25.1],
  e4: [0, 3.4],
  l6: [0, 2.7, 7.9, 17.1, 19.8, 25.9, 37.8, 43, 48.1, 50.7, 57.6, 64.3],
  e5: [0, 6.4],
  e6: [0, 5],
  l7: [0, 2.2, 5.8, 13.3, 18.6, 26.4, 31.6, 39.4, 45.3, 48.6, 54],
};
export const title = 'Seven letters';
export const voices = { eilidh: 'Eilidh', ishbel: 'Ishbel' };
export const pieces = [
  { id: 'e1', at: 60, who: 'eilidh', text: `Hello. It's Eilidh. Thank you for doing this.
There's an old post bag on the back of your bike. It was my gran's. Ishbel Ross.
In nineteen sixty-one she carried the post along this road, from the loch to the harbour, on a bicycle that was older than she was.
When she died, we found seven letters at the bottom of that bag. All in her handwriting. The first six are to the same man.
Not one of them was ever delivered.
I can't ride it myself. So would you finish her round?` },
  { id: 'l1', cue: ['heron', 0.7], at: 620, who: 'ishbel', letter: 1, place: 'Loch Ruadh', text: `Dear Calum,
You won't know my name. I'm the new post. I'm the one who dropped your parcel in the harbour on Tuesday.
I would like to explain. It was the bicycle. It has one good brake, and that isn't the one I was using.
You went in after it with your boots on, and came up holding it over your head like a man who had won something.
Then you opened it, there on the slip, with the water running out of your sleeves. It was a pair of dry socks from your mother.
I have never laughed like that in front of a stranger. I laughed the whole way home along this loch. A heron gave me a look.
So this is to say I am sorry about the parcel.
Also, I am not very sorry.
Yours faithfully, Ishbel Ross. The post.` },
  { id: 'e2', at: 1350, who: 'eilidh', text: `She put a stamp on it. She wrote out his address. And she passed his door every single day.
So why did she keep it?` },
  { id: 'l2', at: 2060, who: 'ishbel', letter: 2, place: 'Bealach na Gaoithe', text: `Dear Calum,
Do you talk to yourself on hills? I do.
I say, just to the next pole. Then, just to the one after. There are snow poles all the way up this pass, so you never need to be brave for longer than a minute.
I told you that today, and you didn't laugh. You said it's how you cross in a bad sea. One wave, and then one wave.
You gave me half your sandwich. And then you asked me something, and I said I would need to think.
I do all my thinking on the way up.
You'll have your answer at the top.
Ishbel.` },
  { id: 'l3', cue: ['geese', 0.4], at: 5080, who: 'ishbel', letter: 3, place: 'An Monadh', text: `Dear Calum,
I'm at the top. I'm writing this on my knee, with my back against the bag, out of the wind.
I can see my whole life from here. That's the loch, where I was born. That's the smoke from my mother's chimney.
And if I turn round there's a bit of silver, no wider than a thread. That's the sea. That's you.
You asked would I come with you. Glasgow first, you said, and then anywhere with a harbour. The last boat of the year goes on Friday, at dusk, and you have signed on.
I have had a whole hill to find a good reason to say no. I couldn't find one.
The geese have just gone over, going south, every one of them shouting about it.
So it's yes, Calum. I'll come down the hill on Friday and tell you.
Ishbel.` },
  { id: 'e3', at: 5960, who: 'eilidh', text: `On the Friday she put on her good coat, and she set off with the mail.
And the weather came in from the west.` },
  { id: 'l4', cue: ['deer', 0.53], at: 6760, who: 'ishbel', letter: 4, place: 'Coille Mhòr', text: `Dear Calum,
It is four in the morning. I'm in the big wood, and I am writing to you so as not to be frightened.
The storm came at dusk. I heard the first tree go, and then they went one after another, like someone walking towards me.
There are eleven across the road. I got the bicycle over three of them. Then I couldn't see my own hands.
I'm in under the roots of one, and it's dry, and there is a deer in here with me. I'm not making that up. She is as scared as I am, and neither of us is mentioning it.
Your boat was to go at dusk. But you couldn't have sailed in this. Nobody could sail in this.
Could they?
As soon as it's light, I'll climb over the rest.
Wait for me.
Ishbel.` },
  { id: 'l5', at: 9750, who: 'ishbel', letter: 5, place: 'Gleann Dubh', text: `Dear Calum,
You sailed.
The harbour master says there was one gap in the weather, and the skipper took it. He says you stood at the rail until he couldn't see you any more.
I had the mail with me.
So I delivered it.
Ishbel.` },
  { id: 'e4', at: 10480, who: 'eilidh', text: `That's all there is of that one.
She didn't write the next letter for forty years.` },
  { id: 'l6', at: 11180, who: 'ishbel', letter: 6, place: 'Rubha nan Ròn', text: `Dear Calum,
I saw you in the paper today. It's nothing bad. You have given a boat to a museum in Nova Scotia, and there's a photograph, and you've no hair at all. I was so pleased.
For a long while I thought I had missed my life by one day.
Then one morning I was coming along here, with the sea on my left hand and the bag half empty, and I noticed I was singing.
I had a husband who couldn't sing, and three children who wouldn't stop. I had this road every day, in all the weather it's got.
I won't post this one either. I kept them because I carried everybody's letters, and these were the only ones that were mine.
I wasn't waiting, Calum. I would like you to know that. I was only keeping them.
Ishbel.` },
  { id: 'e5', at: 12180, who: 'eilidh', text: `I rang the museum. He died a few years after that. They still had a box of his things.
A cap. A tide table. And a pair of socks. Stiff with salt, she said. Never worn.` },
  { id: 'e6', at: 12860, who: 'eilidh', text: `That's the harbour ahead of you. There's one letter left, and I haven't opened it.
It doesn't have his name on it. It says, to whoever finishes the round.` },
  { id: 'l7', at: 13120, who: 'ishbel', letter: 7, place: 'Port Ròn', text: `Dear friend,
I don't know your name, so I hope that will do.
If you have this, you've come the whole way. The loch, and the hill, and the wood. So you know what I know, and there aren't many of us.
I used to think the post was about arriving. It isn't. It's about coming. Every day, somebody looks up, and there you are.
You were tired on the hill, and you went to the next pole. That's all it ever was.
There's a boat comes in about now. I always stopped to watch the lights.
Stop a minute. You've earned it.
And if there's something you have been meaning to say to somebody, post it.
With love, Ishbel. The post.` },
];
