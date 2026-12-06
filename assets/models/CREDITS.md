# Third-party 3D models

## alpine_a110.glb and alpine_a110_wheels.glb

"Alpine A110" by Mona x Supercars is licensed under Creative Commons Attribution
(http://creativecommons.org/licenses/by/4.0/).

- Author: Mona x Supercars (https://sketchfab.com/Car2022)
- Source: https://sketchfab.com/3d-models/alpine-a110-8036744fe1134c718fe0b86e9a089369
- Licence: CC-BY-4.0
- Changes made: split into a body without wheels and four separate wheels, rotated, scaled to the real
  vehicle length (done in the "Double lane change" project, `assets/blender/build_car.py`).

## porsche_911_gt3_rs.glb

"porsche 911 gt3 rs (991.1)" by amogusstrikesback2 is licensed under Creative Commons Attribution
(http://creativecommons.org/licenses/by/4.0/).

- Author: amogusstrikesback2 (https://sketchfab.com/amogusstrikesback2)
- Source: https://skfb.ly/pNB7v (https://sketchfab.com/3d-models/porsche-911-gt3-rs-9911-bb281f892ee94a07abe37e3ac8935f49)
- Licence: CC-BY-4.0
- Changes made: none to the file. When it loads, `assets/js/car-stage.js` splits off the four wheels, turns
  the car to face +X and scales it to the real wheelbase (2.453 m).

## mercedes_w14.glb

"Mercedes F1 W14 [FREE!!]" by 3dblender_1 is licensed under Creative Commons Attribution
(http://creativecommons.org/licenses/by/4.0/).

- Author: 3dblender_1 (https://sketchfab.com/3dblender_1)
- Source: https://skfb.ly/oFSYv
- Licence: CC-BY-4.0
- Changes made: sponsor logos and their textures removed, meshes simplified (232k to 64k triangles),
  wheel nodes renamed wheel_fl ... wheel_rr (`tools/lighten_w14.mjs`). When it loads, `assets/js/car-stage.js`
  splits off the four wheels, turns the car to face +X and scales it to a 3.6 m wheelbase.

Pages that show a model display its credit line; keep it when sharing the module or screenshots.
