"""Builds the draft decks for teacher review: content/review/*.json, and tables for the review sheet.
A row is: word | level | Arabic | meaning | learning point | source | discussion question. Every source here was opened and read on 2026-12-26."""
import json, re, sys
def url(s):
    m = re.match(r"Qur'an (\d+):(\d+)(?:-(\d+))?$", s)
    if m: return f"https://quran.com/{m[1]}/{m[2]}" + (f"-{m[3]}" if m[3] else "")
    m = re.match(r"Sahih al-Bukhari (\d+)$", s)
    if m: return f"https://sunnah.com/bukhari:{m[1]}"
    m = re.match(r"Sahih Muslim (\w+)$", s)
    if m: return f"https://sunnah.com/muslim:{m[1]}"
    assert not s, s
FAMILY = """
Mother|easy|أم|The woman who is your parent.|When a man asked who most deserved his good company, the Prophet ﷺ answered "your mother" three times, and then "your father".|Sahih al-Bukhari 5971|What is one thing your mum does that people might not notice?
Father|easy|أب|The man who is your parent.|Allah tells us to thank Him and to thank both of our parents.|Qur'an 31:14|How could you say thank you to your dad this week?
Grandmother|easy|جدة|The mother of your mum or dad.|Allah tells us to be good to our parents and our relatives, and grandparents are among our closest relatives.|Qur'an 4:36|What story could you ask a grandparent to tell you?
Grandfather|easy|جد|The father of your mum or dad.|The Prophet ﷺ was a grandfather. He kissed his grandson al-Hasan, and said that whoever does not show mercy will not be shown mercy.|Sahih al-Bukhari 5997|How do your grandparents show that they care?
Son|easy|ابن|A boy or man, described by who his parents are.|||What makes parents proud of their children?
Daughter|easy|بنت|A girl or woman, described by who her parents are.|||What makes parents proud of their children?
Older brother|easy|أخ أكبر|A brother who was born before you.|Musa, peace be upon him, asked Allah to give him his brother Harun as a helper, to make him stronger.|Qur'an 20:29-31|How can brothers and sisters make each other stronger?
Younger sister|easy|أخت صغرى|A sister who was born after you.|||What is something you could teach someone younger?
Twins|easy|توأم|Two children born to the same mother at the same time.|||What might be the best and hardest things about being a twin?
Baby cousin|easy||A very young child of your aunt or uncle.|||How should we behave around babies?
Cousin|easy||A child of your aunt or uncle.|Cousins are relatives, and Allah tells us to give relatives what they are due.|Qur'an 17:26|Which relative would you like to know better?
Maternal uncle|medium|خال|Your mum's brother.|The Qur'an names the homes of our maternal uncles among the family homes where we may eat.|Qur'an 24:61|Arabic has a different word for each kind of uncle. Why might that be useful?
Paternal uncle|medium|عم|Your dad's brother.|The Prophet ﷺ said that a man's paternal uncle is like his father.|Sahih Muslim 983|How can an uncle be like a parent?
Maternal aunt|medium|خالة|Your mum's sister.|The Prophet ﷺ placed a girl in the care of her maternal aunt, and said the maternal aunt is like the mother.|Sahih al-Bukhari 2699|How can an aunt be like a parent?
Paternal aunt|medium|عمة|Your dad's sister.|The Qur'an names the homes of our paternal aunts among the family homes where we may eat.|Qur'an 24:61|What makes you feel welcome in someone's home?
Nephew|medium|ابن الأخ / ابن الأخت|The son of your brother or sister.|||If you had a nephew, what kind of uncle or aunt would you want to be?
Niece|medium|بنت الأخ / بنت الأخت|The daughter of your brother or sister.|||If you had a niece, what kind of uncle or aunt would you want to be?
Grandchildren|medium|أحفاد|The children of your children.|Allah lists children and grandchildren among His gifts to us.|Qur'an 16:72|Why might grandchildren feel like a gift?
Great-grandmother|medium||The mother of your grandmother or grandfather.|||What would you ask someone who lived 90 years ago?
In-laws|hard|أصهار|The family you gain through marriage.|Allah tells us that He gave people two kinds of family ties: ties of birth and ties of marriage.|Qur'an 25:54|How can a family make a new member feel welcome?
Family tree|easy|شجرة العائلة|A chart that shows how people in a family are related.|Allah tells us to be mindful of the ties of kinship.|Qur'an 4:1|How far back can you name your family?
Relatives|medium|أقارب|People who belong to the same family.|When people asked what to spend, Allah told them to begin with parents and then close relatives.|Qur'an 2:215|What can you give a relative that costs no money?
Maintaining ties of kinship|hard|صلة الرحم|Keeping good relations with your relatives through kindness, communication and support.|The Prophet ﷺ said that whoever would like more provision and a longer life should keep the ties of kinship.|Sahih al-Bukhari 5986|Which relative have you not spoken to for a while?
Making the first move with a relative|hard||Being kind to a relative even when they have stopped talking to you.|The Prophet ﷺ taught that the one who truly keeps family ties is the one who keeps them when the other side has cut them off.|Sahih al-Bukhari 5991|Why is it hard to go first? What would make it easier?
Visiting relatives|easy|زيارة الأقارب|Going to see people in your family.|Keeping in touch with relatives is part of keeping the ties of kinship, which the Prophet ﷺ encouraged.|Sahih al-Bukhari 5986|What makes a visit special?
Calling your relatives|easy||Phoning family to see how they are.|Keeping in touch with relatives is part of keeping the ties of kinship, which the Prophet ﷺ encouraged.|Sahih al-Bukhari 5986|Who could you call today?
Respecting parents|medium|بر الوالدين|Treating your mum and dad with honour in how you speak and act.|Allah tells us not even to say "uff" to our parents, and to speak to them with noble words.|Qur'an 17:23|What could you say instead of "uff"?
Helping your parents|easy|مساعدة الوالدين|Doing jobs to make things easier for your mum and dad.|Aishah, may Allah be pleased with her, said the Prophet ﷺ used to help his family with the work at home.|Sahih al-Bukhari 676|Which job at home could you do without being asked?
Making du'a for your parents|medium|الدعاء للوالدين|Asking Allah to bless and forgive your mum and dad.|Allah teaches us to ask Him to have mercy on our parents, as they raised us when we were small.|Qur'an 17:24|What would you ask Allah to give your parents?
Being kind to your parents' friends|hard||Respecting the people your mum and dad love.|The Prophet ﷺ taught that one of the best kindnesses to a father is to be good to the people he loved.|Sahih Muslim 2552a|Who are your parents' closest friends?
Looking after grandparents|medium||Helping older family members and keeping them company.|Allah tells us to be especially gentle with parents who reach old age. We can treat our grandparents with that same gentleness.|Qur'an 17:23|What gets harder as people grow older?
Greeting your elders|easy|السلام على الكبير|Saying salam first to people older than you.|The Prophet ﷺ taught that the young should greet the old.|Sahih al-Bukhari 6231|How do you greet the oldest person in your family?
Being gentle with little ones|easy|الرحمة بالصغار|Being patient and caring with younger children.|The Prophet ﷺ taught that whoever does not show mercy will not be shown mercy.|Sahih al-Bukhari 6013|What do you do when a little one annoys you?
Forgiving someone|medium|العفو|Letting go of a wrong that someone did to you.|Yusuf, peace be upon him, told his brothers there was no blame on them that day, and prayed that Allah would forgive them.|Qur'an 12:92|What helps you to forgive?
Saying sorry|easy|الاعتذار|Admitting you were wrong and trying to put it right.|||What makes an apology feel real?
Resolving an argument|medium|الإصلاح بين الناس|Helping people who have fallen out to make peace.|Allah says that believers are brothers, so we should make peace between them.|Qur'an 49:10|What can you say to calm an argument down?
Breaking the silence after a fight|hard||Talking again after you have fallen out.|The Prophet ﷺ said a Muslim should not stay away from his brother for more than three nights, and the better of the two is the one who greets first.|Sahih al-Bukhari 6077|Why is the one who says salam first the better one?
Staying calm when you are angry|medium|كظم الغيظ|Controlling yourself instead of shouting or hurting someone.|A man asked the Prophet ﷺ for advice several times. Each time he told him not to get angry.|Sahih al-Bukhari 6116|What works for you when you feel angry?
Giving gifts|easy|الهدية|Choosing something to make another person happy.|The Prophet ﷺ used to accept gifts and give something in return.|Sahih al-Bukhari 2585|What was the kindest gift you ever received?
Keeping promises|medium|الوفاء بالوعد|Doing what you said you would do.|Allah tells us to keep our commitments, because we will be asked about them.|Qur'an 17:34|How does it feel when someone breaks a promise to you?
Telling the truth at home|medium|الصدق|Being honest with your family, even when it is hard.|The Prophet ﷺ taught that truthfulness leads to goodness, and goodness leads to Paradise.|Sahih al-Bukhari 6094|When is it hardest to be honest?
Eating together|easy|الأكل معًا|Sharing a meal with your family.|The Prophet ﷺ said that food for two is enough for three, and food for three is enough for four.|Sahih al-Bukhari 5392|What is your family's favourite meal together?
Praying together as a family|medium|الصلاة مع الأهل|Offering salah with the people you live with.|Allah told the Prophet ﷺ to tell his family to pray, and to be patient in keeping it up.|Qur'an 20:132|How could you help your family to pray on time?
Looking after an orphan|hard|كفالة اليتيم|Caring for a child whose father has died.|The Prophet ﷺ said that the person who cares for an orphan will be in Paradise with him, like two fingers held together.|Sahih al-Bukhari 6005|What might a child without parents need most?
Your neighbour|easy|الجار|Someone who lives near you.|Jibril kept urging the Prophet ﷺ to be good to neighbours.|Sahih al-Bukhari 6014|What do you know about the people next door?
"""
ACT = """
Putting on a thobe|easy||Getting dressed in a long robe.|||
Looking for your shoes at the masjid|medium||Trying to find your pair on a full shoe rack.|||
Trying to wake up for Fajr|easy|الاستيقاظ لصلاة الفجر|Getting out of bed for the first prayer of the day.|||What helps you wake up for Fajr?
Carrying shopping for your mum|easy||Taking the heavy bags for her.|The Prophet ﷺ said that helping someone lift their load is a charity.|Sahih al-Bukhari 2989|Who could you carry something for this week?
Riding a camel|easy|ركوب الجمل|Sitting up high on a camel as it walks.|||
Packing for Umrah|medium||Getting your bags ready for a trip to Makkah.|||What would you make du'a for in Makkah?
Looking for the moon|medium|تحري الهلال|Searching the sky for the new crescent.|The Prophet ﷺ told Muslims to start fasting when they see the new moon of Ramadan, and to stop when they see the new moon of Shawwal.|Sahih al-Bukhari 1909|Why do Islamic months follow the moon?
Eating a date|easy|أكل التمر|Enjoying a sweet fruit with a stone inside.|||
Drinking Zamzam|easy|شرب زمزم|Drinking water from the well in Makkah.|When Ismail was a baby and his mother had no water left, Allah sent an angel to the place of Zamzam, and water came out.|Sahih al-Bukhari 3364|How did his mother show trust in Allah?
Trying not to fall asleep in class|easy||Fighting to keep your eyes open.|||
Breaking your fast|medium|الإفطار|Eating and drinking after sunset when you have been fasting.|The Prophet ﷺ taught that people will stay in goodness as long as they do not delay breaking the fast.|Sahih al-Bukhari 1957|What is iftar like in your home?
Giving someone a gift|easy|إهداء هدية|Handing over a present.|The Prophet ﷺ used to accept gifts and give something in return.|Sahih al-Bukhari 2585|
Looking for the Qiblah|medium|تحديد القبلة|Working out which way to face for prayer.|Allah tells us to turn our faces towards al-Masjid al-Haram in prayer, wherever we are.|Qur'an 2:144|How do you find the Qiblah in a new place?
Cleaning the masjid|medium|تنظيف المسجد|Sweeping and tidying the place of prayer.|When a person who swept the masjid died, the Prophet ﷺ asked about them, went to the grave and prayed for them.|Sahih al-Bukhari 458|Who looks after your masjid?
Helping an elderly person|medium||Giving an older person a hand.|The Prophet ﷺ said that helping a person onto their ride is a charity.|Sahih al-Bukhari 2989|
Taking off your shoes|easy|خلع النعلين|Slipping off your shoes at the door.|The Prophet ﷺ taught us to put the right shoe on first, and to take the left shoe off first.|Sahih al-Bukhari 5855|
Sharing your food|easy|مشاركة الطعام|Giving someone some of what you are eating.|The Prophet ﷺ said that food for two is enough for three.|Sahih al-Bukhari 5392|
Getting ready for Eid|medium|الاستعداد للعيد|Washing, dressing up and getting excited for Eid.|||What does your family do on Eid morning?
Making wudu|easy|الوضوء|Washing before prayer.|Allah tells us to wash our faces and our arms to the elbows, wipe our heads, and wash our feet to the ankles before we pray.|Qur'an 5:6|Can you name the steps in order?
Using a miswak|easy|السواك|Cleaning your teeth with a small stick from a tree.|The Prophet ﷺ said that if it were not too hard for people, he would have told them to use the miswak before every prayer.|Sahih al-Bukhari 887|
Rolling out a prayer mat|easy||Getting your place ready for prayer.|||
Knocking on a door and waiting|medium|الاستئذان|Asking permission before you go in.|The Prophet ﷺ taught us to ask permission three times, and to go away if there is no answer.|Sahih al-Bukhari 6245|Why is it important to ask before going in?
Saying salam to a friend|easy|إفشاء السلام|Greeting someone with peace. Remember: no talking!|The Prophet ﷺ was asked which parts of Islam are best. He named feeding people, and greeting those you know and those you do not know.|Sahih al-Bukhari 12|
Smiling at someone|easy|طلاقة الوجه|Showing a cheerful face.|The Prophet ﷺ said not to think any good deed is small, even meeting your brother with a cheerful face.|Sahih Muslim 2626|Who could you cheer up today?
Sneezing|easy|العطاس|Atishoo!|The Prophet ﷺ taught us to say "alhamdulillah" when we sneeze. The person who hears it says "yarhamukallah".|Sahih al-Bukhari 6224|What does the person who sneezed say back?
Trying not to yawn|easy|رد التثاؤب|Keeping your mouth closed when you feel tired.|The Prophet ﷺ taught us to hold back a yawn as much as we can.|Sahih al-Bukhari 6226|
Eating with your right hand|easy|الأكل باليمين|Using good manners at the table.|The Prophet ﷺ taught a boy to say Allah's name, eat with his right hand and eat from what was near him.|Sahih al-Bukhari 5376|
Eating food that is too spicy|easy||Your mouth is on fire!|||
Not complaining about dinner|hard|عدم عيب الطعام|Being polite about food you do not like.|The Prophet ﷺ never criticised food. If he liked it he ate it, and if not he left it.|Sahih al-Bukhari 5409|What can you say when you do not like a meal?
Giving water to a thirsty dog|medium|سقي الكلب|Helping an animal that needs a drink.|The Prophet ﷺ told of a man who gave water to a thirsty dog, and Allah forgave him. There is a reward for kindness to every living creature.|Sahih al-Bukhari 2363|How do you treat animals?
Planting a tree|easy|غرس الشجر|Putting a young tree into the ground.|The Prophet ﷺ said that when a person, bird or animal eats from what a Muslim plants, it counts as charity for the planter.|Sahih al-Bukhari 2320|What would you like to plant?
Moving something harmful off the path|medium|إماطة الأذى عن الطريق|Clearing away something that could hurt people.|The Prophet ﷺ said that removing something harmful from the road is a charity.|Sahih al-Bukhari 2989|What could you clear up near your home?
Visiting someone who is ill|medium|عيادة المريض|Going to see a person who is not well.|The Prophet ﷺ told us to feed the hungry and visit the sick.|Sahih al-Bukhari 5649|What would cheer you up if you were ill?
Putting money in the charity box|easy|الصدقة|Giving to help others.|The Prophet ﷺ taught that the upper hand, which gives, is better than the lower hand, which takes.|Sahih al-Bukhari 1429|
Helping with the washing-up|easy||Scrubbing plates and pans at the sink.|The Prophet ﷺ used to help his family at home.|Sahih al-Bukhari 676|
Rocking a baby to sleep|easy||Gently getting a little one to drift off.|||
Calling your grandparents on video|easy||Trying to fit everyone on the screen.|||
Two people making up after an argument|medium|الصلح|Going from cross to friends again.|The Prophet ﷺ said that when two people have fallen out, the better one is the one who gives salam first.|Sahih al-Bukhari 6077|
Walking humbly|hard|المشي بتواضع|Walking calmly, without showing off.|Allah describes His true servants as those who walk gently on the earth.|Qur'an 25:63|What does showing off look like?
Lowering your voice|medium|غض الصوت|Going from loud to quiet.|Luqman advised his son to walk at a steady pace and to lower his voice.|Qur'an 31:19|When is it hardest to keep your voice down?
Learning to write Arabic letters|medium|تعلم الكتابة العربية|Copying letters from right to left.|||
Memorising a surah|medium|حفظ سورة|Repeating and repeating until you know it by heart.|||Which surah would you like to learn next?
Getting on a plane for Hajj|medium||Starting the big journey.|||
Being squashed on a busy bus|easy||Holding on tight with no space to move.|||
Waiting for the adhan at iftar|medium|انتظار أذان المغرب|Watching the clock when you are hungry.|||What do you do in the last ten minutes?
"""
def deck(text, name, code):
    old = {c["word"]: c["id"] for c in json.load(open(f"src/content/decks/{name}.json"))["cards"]}
    out = []
    for n, line in enumerate(text.strip().split("\n"), 1):
        p = line.split("|"); assert len(p) == 7, line
        word, level, ar, meaning, point, src, q = [x.strip() for x in p]
        assert bool(point) == bool(src), word
        c = dict(ref=f"{code}{n}", id=old.get(word) or f"{name}-" + re.sub(r"[^a-z0-9]+", "-", word.lower()).strip("-"), word=word, arabic=ar, level=level, meaning=meaning,
                 point=point, pointKind="summary" if point else "", source=src, sourceUrl=url(src), question=q,
                 origin="teacher brief" if word in old else "draft", verification="source opened and read 2026-12-26" if src else "everyday, no religious claim", approval="waiting")
        out.append({k: v for k, v in c.items() if v})
    assert len({c["id"] for c in out}) == len(out); assert set(old) <= {c["word"] for c in out}, set(old) - {c["word"] for c in out}
    json.dump(out, open(f"content/review/{name}.json", "w"), ensure_ascii=False, indent=1); return out
def table(cards):
    r = ["| No. | Word | Level | Meaning | Learning point | Source | Talk about it |", "|---|---|---|---|---|---|---|"]
    for c in cards:
        w = c["word"] + (f" ({c['arabic']})" if c.get("arabic") else "")
        s = f"[{c['source']}]({c['sourceUrl']})" if c.get("source") else ""
        r.append(f"| {c['ref']} | {w} | {c['level'].capitalize()} | {c['meaning']} | {c.get('point','')} | {s} | {c.get('question','')} |")
    return "\n".join(r)
if __name__ == "__main__":
    f, a = deck(FAMILY, "family", "F"), deck(ACT, "act", "A")
    for n, d in (("family", f), ("act", a)): open(f"/tmp/w/{n}.md", "w").write(table(d))
    print(len(f), len(a), sum("source" in c for c in f), sum("source" in c for c in a), sorted({c["source"] for c in f + a if "source" in c}))
