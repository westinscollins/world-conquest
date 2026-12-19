---
id: 03-the-digital-age-19
title: AlexNet and the Deep Learning Breakthrough
year: 2012
date: 30 September 2012
place: University of Toronto, Canada
wiki: AlexNet
parent: Deep Blue Defeats Garry Kasparov
---
In September 2012, a neural network called AlexNet, built by University of Toronto researchers Alex Krizhevsky, Ilya Sutskever and Geoffrey Hinton, won the ImageNet image-recognition competition by a stunning margin. Its victory convinced the technology world that "deep learning," in which computers learn patterns from huge amounts of data, was the future of artificial intelligence.

## Background
For decades, artificial intelligence researchers had split into rival camps. One approach, which produced chess machines like Deep Blue, relied on carefully written rules and powerful search. Another approach, inspired loosely by the brain, used artificial "neural networks": layers of simple connected units that adjust their connections as they learn from examples. Neural networks had enjoyed bursts of popularity, notably in the 1980s when Hinton and colleagues popularized a training method called backpropagation, but they were often slow and disappointing, and many researchers abandoned them.

Two things changed in the 2000s. First, the internet produced enormous collections of digital data, including billions of photos. In 2009, the Stanford computer scientist Fei-Fei Li and her team released ImageNet, a database of millions of labelled images organized into thousands of categories, using online workers to tag the pictures. From 2010 it hosted an annual contest in which programs had to identify objects in photos from 1,000 categories. Second, graphics processing units (GPUs), chips designed for video games, turned out to be excellent at the kind of arithmetic neural networks need.

## What happened
Krizhevsky, a graduate student in Hinton's lab, trained a "convolutional" neural network, a design pioneered by Yann LeCun in the 1980s and 1990s for reading handwritten digits. AlexNet was far larger than earlier versions, with around 60 million adjustable parameters and eight learning layers. Krizhevsky trained it on two ordinary Nvidia gaming graphics cards in his bedroom over about a week, using tricks such as "dropout" to keep it from simply memorizing the training images.

When the 2012 ImageNet results were announced, AlexNet's top-five error rate, the share of photos where the right answer was not among its five best guesses, was about 15.3 percent. The second-best entry, using older techniques, scored about 26.2 percent. In a field where progress usually came in small steps, this was a leap. The team presented their paper at the NeurIPS conference in December 2012.

## Key people
- **Alex Krizhevsky** – graduate student who designed and trained AlexNet.
- **Ilya Sutskever** – co-author who later co-founded OpenAI.
- **Geoffrey Hinton** – their supervisor, a long-time champion of neural networks.
- **Fei-Fei Li** – computer scientist who created the ImageNet dataset and competition.
- **Yann LeCun** – pioneer of convolutional neural networks.

## Why it matters
AlexNet triggered a rush into deep learning. Within a few years, neural networks dominated image recognition, speech recognition and machine translation. Tech giants raced to hire experts: in 2013 Google acquired the small company Hinton, Krizhevsky and Sutskever had formed. Nvidia, whose chips made the training possible, became one of the world's most valuable companies as demand for AI hardware soared.

## Legacy
Deep learning powers many everyday technologies, from face unlocking on phones and voice assistants to photo search and medical image analysis. It also led directly to systems such as AlphaGo and the large language models behind chatbots. In 2018, Hinton, LeCun and Yoshua Bengio shared the Turing Award for their work on deep learning, and in 2024 Hinton shared the Nobel Prize in Physics for foundational work on neural networks. Hinton later warned publicly about the potential dangers of advanced AI.

## Did you know?
In 2025 the original AlexNet source code was released publicly by the Computer History Museum together with Google, which owned it.
