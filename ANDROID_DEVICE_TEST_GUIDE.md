# Android-এ microphone ও export পরীক্ষা

## 1. নতুন APK ইনস্টল করুন

1. নতুন `Mouth-to-SFX-debug.apk` ডাউনলোড করুন।
2. আগের Mouth to SFX build ইনস্টল থাকলে, নতুন build ইনস্টল করতে Android যদি signature conflict দেখায়, আগে পুরোনো app uninstall করুন।
3. Downloads বা Files app থেকে APK খুলুন। Prompt এলে ওই app-এর জন্য **Install unknown apps** চালু করে install শেষ করুন।
4. App খুলে **Open Studio** চাপুন।

## 2. Microphone permission পরীক্ষা

1. ফোনের Quick Settings-এ **Microphone access** চালু আছে কিনা দেখুন। Android-এর global microphone switch বন্ধ থাকলে app permission থাকলেও রেকর্ড হবে না।
2. Studio-তে **Tap or hold to record** চাপুন। প্রথমবার Android-এর **Allow Mouth to SFX to record audio?** permission prompt আসার কথা।
3. **While using the app** বা সমতুল্য allow option বেছে নিন।
4. Status-এ recording দেখা গেলে ফোনের microphone-এর কাছে 2–3 সেকেন্ড কথা বলুন বা শব্দ করুন।
5. মোবাইলে আবার capture button চাপুন। Recording থামবে এবং app voice curve বিশ্লেষণ করে SFX preview চালাবে। সর্বোচ্চ 6 সেকেন্ড পরে recording নিজে থামে।
6. **Inspector** চালু করে pitch, RMS energy, zero-crossing ও transient-এর মান আসছে কিনা দেখুন। Signal strip-এ curve দেখা উচিত।

## 3. Permission আগে deny করা থাকলে

1. Android **Settings → Apps → Mouth to SFX → Permissions → Microphone** খুলুন।
2. **Allow only while using the app** দিন, তারপর app আবার খুলে capture button চাপুন।
3. Android একাধিকবার deny করার পর prompt আর না দেখালে, একই Settings পাতায় permission allow করুন। এরপর app-এ ফিরে আবার চেষ্টা করুন।
4. App-এ microphone error এলে global **Microphone access** switch চালু আছে কিনা এবং অন্য কোনো app microphone ব্যবহার করছে কিনা দেখুন।

## 4. Export পরীক্ষা

1. Microphone permission না দিয়েও পরীক্ষা করতে **Open Studio → MIC-FREE DEMOS → Tik-Pop** বেছে নিন। Sound তৈরি হলে **Export** চাপুন।
2. **WAV · 16-bit PCM** নির্বাচন করুন। Toast-এ `Downloads/Mouth to SFX/...wav` দেখালে Android-এ save সম্পন্ন হয়েছে।
3. Files app-এ **Downloads → Mouth to SFX** খুলে WAV ফাইলটি খুঁজে চালিয়ে দেখুন।
4. একইভাবে **MP3 · 192 kbps**, **4× Variations · ZIP**, এবং **Save JS recipe** পরীক্ষা করুন। প্রত্যেকটি ফাইল ওই folder-এ থাকা উচিত।
5. Android 9 বা তার আগের version হলে, প্রথম save-এর সময় storage permission prompt আসতে পারে। Allow করে export আবার করুন। নতুন Android version-এ app সরাসরি Downloads-এ ফাইল লেখে; আলাদা storage permission prompt লাগে না।

## 5. Export ব্যর্থ হলে

- App-এ success বা error toast আসা পর্যন্ত অপেক্ষা করুন। Export চলার সময় button নিষ্ক্রিয় থাকবে।
- Files app-এর Downloads folder refresh করুন এবং `Mouth to SFX` subfolder খুলুন।
- App বন্ধ করে আবার খুলে একটি demo দিয়ে export করুন। ZIP ফাইল তৈরি হতে WAV-এর চেয়ে বেশি সময় লাগতে পারে।
- Error toast-এ permission-এর কথা থাকলে Android Settings থেকে Microphone permission বা Android 9-and-earlier storage permission allow করুন।
