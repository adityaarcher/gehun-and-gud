// Sample menu loaded into an empty database. Edit it later from the admin dashboard.
// Real photos go in public/images/products/<name>.jpg. If a photo is missing, the server serves the matching .svg illustration.
const img = (n) => `/images/products/${n}.jpg`;
const items = [
  ["Whole-wheat loaf", "Breads", "Soft sandwich-style loaf made with stone-ground whole-wheat flour and a slow overnight rest.", 60, "400 g loaf", "whole-wheat-loaf", "whole wheat healthy toast"],
  ["Pav", "Breads", "Pillowy dinner buns, baked in a tray so they pull apart warm. Made for pav bhaji and vada pav.", 40, "pack of 6", "pav", "buns soft pav bhaji vada"],
  ["Multigrain loaf", "Breads", "Dense, nutty loaf with oats, flax, sunflower and sesame seeds.", 80, "400 g loaf", "multigrain-loaf", "multigrain healthy seeds fibre"],
  ["Garlic bread", "Breads", "Crisp baguette slices with garlic butter and parsley. Best eaten the same day.", 70, "4 slices", "garlic-bread", "garlic butter snack party"],
  ["Nankhatai", "Biscuits and rusks", "Crumbly ghee shortbread cookies with cardamom and an almond flake on top.", 120, "250 g", "nankhatai", "cookie ghee cardamom tea gift"],
  ["Jeera biscuits", "Biscuits and rusks", "Salty-sweet cumin biscuits that go with a hot cup of chai.", 90, "250 g", "jeera-biscuits", "cumin salty tea chai"],
  ["Atta rusk", "Biscuits and rusks", "Twice-baked whole-wheat rusk for dunking in tea.", 100, "250 g", "atta-rusk", "rusk tea chai whole wheat"],
  ["Jaggery banana cake", "Cakes and pastries", "Moist banana cake sweetened with jaggery and topped with walnuts.", 45, "1 slice", "banana-cake", "jaggery banana sweet slice"],
  ["Chocolate cake", "Cakes and pastries", "Three layers of dark chocolate sponge with ganache. Ideal for birthdays.", 400, "500 g", "chocolate-cake", "birthday party celebration chocolate", true],
  ["Fruit cake", "Cakes and pastries", "Rich cake loaded with tutti-frutti, raisins and cashews, finished with icing sugar.", 450, "500 g", "fruit-cake", "festive christmas gift dry fruit", true],
  ["Vanilla cupcake", "Cakes and pastries", "Light vanilla sponge with pink buttercream and sprinkles.", 50, "1 piece", "cupcake", "kids birthday party sweet"],
  ["Walnut brownie", "Cakes and pastries", "Fudgy chocolate brownie with a crackly top and crunchy walnuts.", 60, "1 piece", "brownie", "chocolate dessert walnut"],
  ["Pineapple pastry", "Cakes and pastries", "Soft sponge layered with whipped cream and pineapple, topped with a cherry.", 55, "1 piece", "pineapple-pastry", "pineapple cream fruit dessert"],
  ["Veg puff", "Savoury bakes", "Flaky puff pastry filled with spiced potato, peas and carrot.", 30, "1 piece", "veg-puff", "savoury snack tea vegetable"],
  ["Paneer puff", "Savoury bakes", "Flaky puff pastry stuffed with paneer, onion and capsicum.", 40, "1 piece", "paneer-puff", "savoury snack paneer cheese"],
];
module.exports = items.map(([name, category, description, price, unit, slug, tags, notice], i) => ({
  name, category, description, price, unit, image: img(slug), tags, notice: !!notice, sort: i + 1,
}));
