# [Bottle cap counter]

> Fundamentals Pipeline assignment — Technology-Driven Design, University of Antwerp

## 1. Component / Challenge Chosen
The challenge of this project is to automatically count bottles with and without crown caps in a bottle crate.

Counting bottles manually takes time and can lead to mistakes, especially when several crates need to be counted.

I chose this challenge because it is a practical problem that can be solved using artificial intelligence and image recognition.

The Bottle Cap Counter allows users to take a picture of a bottle crate or upload an image. The application analyses the bottles and counts how many have a crown cap and how many do not.

Each crate contains 24 bottles, arranged in 6 columns and 4 rows.
## 2. Model Type: Teachable Machine or Roboflow
- [ ] Teachable Machine
The image classification model was trained using Google Teachable Machine.

The model has two classes:

Cap: A bottle with a crown cap.

No cap: A bottle without a crown cap.
## 3. Model Files / API Details
Model files location: /model

Model type: TensorFlow.js (Teachable Machine)

Model classes: Cap and No cap

The exported Teachable Machine model contains:

model.json

metadata.json

weights.bin

The model is stored locally in the repository and loaded by the website using TensorFlow.js.


## 4. Known Limitations
The accuracy of the classification can depend on lighting conditions, image quality and bottle orientation.

The model may sometimes have difficulty distinguishing between bottles with and without a crown cap.

The automatic crate detection may not work perfectly in every situation.

The camera and image analysis work best when the entire bottle crate is clearly visible.

## 5. Screenshot / GIF
<!-- Add an image or GIF of the app running and reference it here. -->

![demo](./demo.gif)

## 6. Live Demo (GitHub Pages)

**Live link:** https://<username>.github.io/<repo-name>/

## 7. Feedback & Iteration
Who I tested with:
I tested the application myself using a webcam and pictures of bottle crates.

What I was checking (hypothesis):
I wanted to find out whether the trained model could correctly distinguish bottles with and without crown caps and whether the website could automatically count them.

What I learned:
The model was able to recognise individual bottles with and without crown caps quite accurately during initial tests. I also learned that the website needs a clear and simple interface to make the counting process easy to use.

What I changed as a result:
I improved the website interface and added the possibility to analyse multiple crates while keeping a cumulative total. I also corrected an issue with the model prediction function to make the analysis work correctly.

## 8. Development Notes (optional)
The website was developed with the help of an LLM assistant.

The LLM was used to help write and improve the HTML, CSS and JavaScript code. The generated code was manually added, tested and corrected.

One issue occurred because the website used an incorrect model prediction function. This was corrected by using the Teachable Machine predict() function instead of classify().
## 9. Add yourself to the class gallery

Once this repo is live, submit a pull request to the class gallery repo
adding your entry — see its `CONTRIBUTING.md` for the (browser-only,
no local git needed) steps. This is how the instructor and the rest of
the class find your project.

## Repository Structure

```
├── index.html
├── style.css
├── script.js
├── images/              # one subfolder per class — see note below
│   ├── part-7/
│   ├── part-2/
│   └── ...
├── demo.gif             # screenshot or short screen recording
└── README.md
```

**Storing and reloading your dataset:** 
The training images are stored in the images folder, separated into two class folders:

images/Cap/

images/No cap/

This allows the dataset to be downloaded and uploaded again to Teachable Machine if the model needs to be retrained.

To reload the dataset:

Download the repository using Code → Download ZIP.

Extract the ZIP file on your computer.

Open Teachable Machine.

Upload the images from the corresponding class folders.

The original training images are kept in the repository so the dataset can be reused in the future.
