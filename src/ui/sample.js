// Example documents shown on first visit.

const original = `On Keeping a Notebook

For most of my life I have carried a small notebook in my back pocket. It is not a diary, and it is rarely tidy. It holds grocery lists, half-remembered lines of poetry, the names of birds I could not identify, and the occasional phone number that never got called.

The habit began in school. A teacher told us that ideas are like fish: if you do not net them right away, they slip back into the water and are gone. I did not believe her at the time. I believe her now.

There is a particular pleasure in paging back through an old notebook. You find a sentence you do not remember writing, and for a moment it feels like a note from a stranger. Sometimes the stranger is wise. More often the stranger is simply hungry, or late, or worried about the weather.

People ask whether a phone would do the same job. In some ways it would do it better, since a phone can search, sort and back itself up. But a phone is also a door into everything else, and I find that once I open it to write something down, I rarely remember what I meant to write.

Paper is slower, and that slowness is the point. Writing by hand forces me to choose words before I spend the ink. It also leaves a record of hesitation: the crossed-out word, the arrow that moves a phrase to the end of the line, the question mark in the margin.

I have filled thirty-one notebooks so far. They live in a shoebox under the bed, numbered on the spine with a silver pen. I have never lost one, although number twelve went through the wash and now reads like a watercolor.

The notebooks are not meant to be read by anyone else. Still, I sometimes imagine a grandchild finding the shoebox one day and trying to make sense of it all. I hope they find something useful. I hope, at least, that they find the lists funny.

If you want to start a notebook of your own, my advice is simple. Buy a cheap one, so you are not afraid to ruin it. Carry it everywhere. Write down anything that makes you pause, even if it seems trivial at the time.

The rest takes care of itself.`;

const revised = `On Keeping a Notebook

For most of my adult life I have carried a small notebook in my back pocket. It is not a diary, and it is rarely tidy. It holds grocery lists, half-remembered lines of poetry, the names of birds I could not identify, and the occasional phone number that never got called.

The habit began in school, when a teacher told us that ideas are like fish: if you do not net them right away, they slip back into the water and are gone. I did not believe her at the time. I believe her now.

There is a particular pleasure in paging back through an old notebook. You find a sentence you do not remember writing. For a moment it feels like a note from a stranger. Sometimes the stranger is wise. More often the stranger is simply hungry, or late, or worried about the weather.

People often ask whether a phone would do the same job. In some ways it would do it better, since a phone can search, sort and back itself up. But a phone is also a door into everything else. Once I open it to write something down, I rarely remember what I meant to write.

Paper is slower, and that slowness is the point. Writing by hand makes me choose my words before I spend the ink. It also leaves a record of hesitation: the crossed-out word, the arrow that moves a phrase to the end of the line, the question mark in the margin.

I have filled thirty-four notebooks so far. They live in a shoebox under the bed, numbered on the spine with a silver pen. I have never lost one, although number twelve went through the wash and now reads like a watercolor. Number twenty-two has a coffee ring on every page.

The notebooks are not meant to be read by anyone else. I hope they find something useful. Still, I sometimes imagine a grandchild finding the shoebox one day and trying to make sense of it all.

If you want to start a notebook of your own, my advice is simple. Buy a cheap one, so you are not afraid to ruin it. Carry it everywhere, including places where you think nothing will happen. Write down anything that makes you pause, even if it seems trivial at the time.

Most of what you write will never matter. A few lines will matter more than you can guess, and you will not know in advance which ones.

The rest takes care of itself.`;

export const SAMPLE = {
  left: { name: 'notebook-v1.txt', text: original },
  right: { name: 'notebook-v2.txt', text: revised },
};
