# Dawai Samajh (دوائی سمجھ)

A mobile web app that explains a doctor's prescription in simple spoken Urdu, then checks that the patient has understood it.

**Unique features**

1. **Samajh aayi?** The app shows the medicine's picture and asks when to take it. The patient speaks or taps. If the answer is wrong, the app explains again and asks again. After three wrong answers it asks for a family member's help.
2. **Apnon ki awaaz.** A family member records a message. That voice plays when it is time for the medicine. Family who live far away can send a WhatsApp voice note, and the file can be added instead.

## Run it

**On a computer:** unzip the folder and open `index.html` in Chrome or Edge. Press **نمونہ پرچی دیکھیں** (sample prescription). Demo mode needs no internet and no API key.

**On a phone:** the microphone needs an `https` link, so put the folder online first. Two free ways:

- **GitHub Pages:** upload the files to a repository, then Settings > Pages > Deploy from a branch.
- **Netlify Drop:** open app.netlify.com/drop and drag the folder in.

After the first visit, the online version also opens without internet.

## Read a real prescription

1. Make a free Gemini API key at aistudio.google.com.
2. In the app, open settings (top left), then **صرف ایپ لگانے والے کے لیے** (only for the person setting up the app), and paste the key. This is done once. Patients never see it.
3. Take a photo of the prescription. Cover the patient's name first, because the photo is sent to Google.

The key is never in the code. It stays in your browser and is forgotten when the tab closes, unless you tick "remember". Never upload your key to GitHub.

If Google is busy or slow, or the free limit of one model is used up, the app tries two other Gemini Flash models by itself. Error messages show Google's code. If every model fails, change `DEFAULT_MODEL` in `js/services.js` to a current Gemini Flash model.

## Urdu voice

The app uses the voices already on the device. Settings shows whether an Urdu voice was found. If there is none, it uses a Hindi voice, which says the same words. On Android, add Urdu in Settings > Text-to-speech.

Some voices, and understanding spoken answers, need internet. Tapping the pictures always works.

## Safety rules in the app

- Anything unclear or missing is marked "Pharmacist se poochein". It is never guessed.
- If the paper says "twice a day" without the times, the app does not choose them. A person does, or the line goes to the pharmacist.
- A person confirms every line before it is explained, and counts the medicines against the paper.
- The patient is never asked to say a medicine's name.
- If the app is not sure what the patient said, it does not mark the answer wrong. It asks for a tap.
- A missed dose shows "ask the pharmacist or doctor" and "do not take a double dose".
- The app does not give medical advice and does not change a dose.

## Limits

- Reminders ring only while the app is open on the screen.
- It handles tablets, capsules, syrup in ml and drops, taken in the morning, afternoon or night. Other medicines go to the pharmacist.
- AI can misread handwriting. The confirm step is there for this reason.
- This is a student prototype. It has not been tested with patients.

## Files

```
index.html               the page
css/style.css            design
js/logic.js              rules: sentences, answers, days, reminders
js/services.js           Gemini, voice, recording, storage
js/icons.js              drawings
js/demo.js               invented sample prescription
js/app.js                the screens
sw.js                    lets the online version open without internet
manifest.webmanifest     lets a phone install the app
assets/                  fonts, icon, sample prescription picture
tests/logic.test.js      tests; run with: node tests/logic.test.js
```

**Design:** the app opens with a capsule whose two halves join. Tap to skip it. Morning, afternoon and night each have their own light, so a person who cannot read still knows the time. Movement shows what is happening (a voice is speaking, the paper is being read, the answer was right). It switches off for people who turn off animations on their phone. To change the colour, write `data-look="plum"` or `data-look="black"` in the `<html>` line of `index.html`.

Built with HTML, CSS and JavaScript, with no framework and nothing to install. Fonts: Noto Nastaliq Urdu and Noto Sans (SIL Open Font License).
