# Product images and how to replace them

The shop shows an image for each product. The 15 current images are food images supplied by the project author.
If an image file is missing, the shop shows a simple illustration with the same name, so there is never a broken picture.
To replace an image with another photo, use either method below, or both.

## Where to get photos you may use
- **Your own photos** of real bakery items are best. There is no licence question.
- **Free stock sites:** Pexels (pexels.com), Unsplash (unsplash.com) and Pixabay (pixabay.com). Their licences allow free use,
  including in projects like this. Open each photo's licence note to confirm, and list the photographer in the credits below.
- **Do not** save pictures from Google Images, Instagram, Zomato, Swiggy or other bakeries' websites. They belong to someone else.

Search ideas: "whole wheat bread loaf", "pav buns", "multigrain bread", "garlic bread", "nankhatai cookies", "jeera biscuits",
"rusk toast", "banana cake slice", "chocolate cake", "fruit cake", "vanilla cupcake", "walnut brownie", "pineapple pastry",
"vegetable puff", "paneer puff".

Good photos are landscape (wider than tall), bright, with the food filling most of the frame, at least 800 pixels wide.

## Method A: upload from the admin dashboard (no code, no GitHub)
1. Open `/admin` on your live site and log in.
2. Go to **Products**, press **Edit** on a product.
3. Under **Upload a photo**, choose the file and press **Save product**.
The browser shrinks the photo to 1000 pixels wide and the server stores it in the database, so it survives restarts.
Photos up to about 10 MB are fine. Repeat for each product.

## Method B: put the files in the project
Name each file exactly as below, put it in `public/images/products/`, then commit and push.
A `.jpg` photo is used instead of the illustration automatically.

| Product | File name |
|---|---|
| Whole-wheat loaf | `whole-wheat-loaf.jpg` |
| Pav | `pav.jpg` |
| Multigrain loaf | `multigrain-loaf.jpg` |
| Garlic bread | `garlic-bread.jpg` |
| Nankhatai | `nankhatai.jpg` |
| Jeera biscuits | `jeera-biscuits.jpg` |
| Atta rusk | `atta-rusk.jpg` |
| Jaggery banana cake | `banana-cake.jpg` |
| Chocolate cake | `chocolate-cake.jpg` |
| Fruit cake | `fruit-cake.jpg` |
| Vanilla cupcake | `cupcake.jpg` |
| Walnut brownie | `brownie.jpg` |
| Pineapple pastry | `pineapple-pastry.jpg` |
| Veg puff | `veg-puff.jpg` |
| Paneer puff | `paneer-puff.jpg` |

Keep each file under about 300 KB so the page stays fast. Free tools such as squoosh.app can shrink a photo.

## Photo credits
The 15 current product images were supplied by the project author, Aditya Mishra, and cropped from a single image sheet.
If you replace any of them with stock photos, add one line per photo here, for example: `Pav: photo by NAME on Pexels`.
