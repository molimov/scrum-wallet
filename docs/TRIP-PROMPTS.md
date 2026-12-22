# 旅行の絵：Gemini 用プロンプト

積み立てが進むと絵が現れる、旅行の積み立て用の絵です。アプリから Gemini にはつなぎません。ここにあるプロンプトで作った画像を `frontend/img/trip/` に置いて、アプリに同梱します。

## 分け方

「旅の一番の目的」で9種類、「季節」で4種類に分けて、9 × 4 ＝ 36枚にします。

- **旅の一番の目的**：積み立てを作るときに、ひとつだけ選びます。温泉のある山へ行く旅でも、一番の目的が温泉なら「温泉宿」を選びます。こうすると、どの旅もどれか一つに必ず入り、二つに入ることはありません。
- **季節**：旅行の期日の月から自動で決まります（3〜5月は春、6〜8月は夏、9〜11月は秋、12〜2月は冬）。期日がない場合は、積み立てを作った月で決めます。

| 大きな分け方 | 目的 | ファイル名の頭 |
|---|---|---|
| 自然 | 海・島 | `sea-` |
| 自然 | 山・高原 | `mountain-` |
| 自然 | 湖・川・滝 | `lake-` |
| 自然 | 花畑・田園 | `field-` |
| 街 | 都会 | `city-` |
| 街 | 日本の古い町並み | `oldtown-` |
| 街 | 海外の街 | `abroad-` |
| 休む | 温泉宿 | `onsen-` |
| 遊ぶ | 遊園地・お祭り | `fun-` |

## 作り方

1. Gemini の画像生成で、下のプロンプトを1つずつそのまま貼ります（英語のほうが絵の指示が通りやすいので英語にしています）。
2. 縦横比は 4:3 にします。画面で選べる場合は、そちらでも 4:3 を選びます。
3. 気に入ったものを `ファイル名.png` で保存し、`frontend/img/trip/` に入れます。私の方で WebP（約1/3の大きさ）に変えて、アプリにつなぎます。
4. 雰囲気がそろわないときは、最初に気に入った1枚を参考画像として添えて、「Match the painting style, palette and brushwork of the attached image exactly.」を最後に足します。

どのプロンプトも、最後の段落（画風）は同じです。画風を変えたいときは、そこだけ全部まとめて差し替えます。

### 共通の画風

```
Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 海・島（自然）

### 1. 海・島・春　→ `sea-spring.png`

```
A painting of a small sunny island beach with turquoise water, a white sandy cove, a wooden pier and a sailboat on the horizon. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 2. 海・島・夏　→ `sea-summer.png`

```
A painting of a small sunny island beach with turquoise water, a white sandy cove, a wooden pier and a sailboat on the horizon. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 3. 海・島・秋　→ `sea-autumn.png`

```
A painting of a small sunny island beach with turquoise water, a white sandy cove, a wooden pier and a sailboat on the horizon. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 4. 海・島・冬　→ `sea-winter.png`

```
A painting of a small sunny island beach with turquoise water, a white sandy cove, a wooden pier and a sailboat on the horizon. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 山・高原（自然）

### 5. 山・高原・春　→ `mountain-spring.png`

```
A painting of a high mountain plateau with layered ridges, a winding trail, a small hut and wide open sky. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 6. 山・高原・夏　→ `mountain-summer.png`

```
A painting of a high mountain plateau with layered ridges, a winding trail, a small hut and wide open sky. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 7. 山・高原・秋　→ `mountain-autumn.png`

```
A painting of a high mountain plateau with layered ridges, a winding trail, a small hut and wide open sky. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 8. 山・高原・冬　→ `mountain-winter.png`

```
A painting of a high mountain plateau with layered ridges, a winding trail, a small hut and wide open sky. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 湖・川・滝（自然）

### 9. 湖・川・滝・春　→ `lake-spring.png`

```
A painting of a calm lake fed by a waterfall, surrounded by forested hills, a rowing boat drifting near the shore. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 10. 湖・川・滝・夏　→ `lake-summer.png`

```
A painting of a calm lake fed by a waterfall, surrounded by forested hills, a rowing boat drifting near the shore. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 11. 湖・川・滝・秋　→ `lake-autumn.png`

```
A painting of a calm lake fed by a waterfall, surrounded by forested hills, a rowing boat drifting near the shore. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 12. 湖・川・滝・冬　→ `lake-winter.png`

```
A painting of a calm lake fed by a waterfall, surrounded by forested hills, a rowing boat drifting near the shore. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 花畑・田園（自然）

### 13. 花畑・田園・春　→ `field-spring.png`

```
A painting of rolling countryside with patchwork fields, a flower meadow in the foreground and a lone tree on a hill. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 14. 花畑・田園・夏　→ `field-summer.png`

```
A painting of rolling countryside with patchwork fields, a flower meadow in the foreground and a lone tree on a hill. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 15. 花畑・田園・秋　→ `field-autumn.png`

```
A painting of rolling countryside with patchwork fields, a flower meadow in the foreground and a lone tree on a hill. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 16. 花畑・田園・冬　→ `field-winter.png`

```
A painting of rolling countryside with patchwork fields, a flower meadow in the foreground and a lone tree on a hill. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 都会（街）

### 17. 都会・春　→ `city-spring.png`

```
A painting of a lively big-city skyline at dusk seen from a riverside promenade, glowing windows, a bridge with tiny lights. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 18. 都会・夏　→ `city-summer.png`

```
A painting of a lively big-city skyline at dusk seen from a riverside promenade, glowing windows, a bridge with tiny lights. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 19. 都会・秋　→ `city-autumn.png`

```
A painting of a lively big-city skyline at dusk seen from a riverside promenade, glowing windows, a bridge with tiny lights. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 20. 都会・冬　→ `city-winter.png`

```
A painting of a lively big-city skyline at dusk seen from a riverside promenade, glowing windows, a bridge with tiny lights. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 日本の古い町並み（街）

### 21. 日本の古い町並み・春　→ `oldtown-spring.png`

```
A painting of a quiet old Japanese town street with wooden machiya houses, tiled roofs, paper lanterns and a stone-paved slope leading to a pagoda. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 22. 日本の古い町並み・夏　→ `oldtown-summer.png`

```
A painting of a quiet old Japanese town street with wooden machiya houses, tiled roofs, paper lanterns and a stone-paved slope leading to a pagoda. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 23. 日本の古い町並み・秋　→ `oldtown-autumn.png`

```
A painting of a quiet old Japanese town street with wooden machiya houses, tiled roofs, paper lanterns and a stone-paved slope leading to a pagoda. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 24. 日本の古い町並み・冬　→ `oldtown-winter.png`

```
A painting of a quiet old Japanese town street with wooden machiya houses, tiled roofs, paper lanterns and a stone-paved slope leading to a pagoda. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 海外の街（街）

### 25. 海外の街・春　→ `abroad-spring.png`

```
A painting of a colorful old European harbor town with narrow houses in pastel colors, cobblestones, café tables and a church tower. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 26. 海外の街・夏　→ `abroad-summer.png`

```
A painting of a colorful old European harbor town with narrow houses in pastel colors, cobblestones, café tables and a church tower. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 27. 海外の街・秋　→ `abroad-autumn.png`

```
A painting of a colorful old European harbor town with narrow houses in pastel colors, cobblestones, café tables and a church tower. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 28. 海外の街・冬　→ `abroad-winter.png`

```
A painting of a colorful old European harbor town with narrow houses in pastel colors, cobblestones, café tables and a church tower. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 温泉宿（休む）

### 29. 温泉宿・春　→ `onsen-spring.png`

```
A painting of a traditional Japanese hot-spring inn in a mountain valley, steam rising from an outdoor rock bath, a wooden veranda and warm lantern light. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 30. 温泉宿・夏　→ `onsen-summer.png`

```
A painting of a traditional Japanese hot-spring inn in a mountain valley, steam rising from an outdoor rock bath, a wooden veranda and warm lantern light. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 31. 温泉宿・秋　→ `onsen-autumn.png`

```
A painting of a traditional Japanese hot-spring inn in a mountain valley, steam rising from an outdoor rock bath, a wooden veranda and warm lantern light. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 32. 温泉宿・冬　→ `onsen-winter.png`

```
A painting of a traditional Japanese hot-spring inn in a mountain valley, steam rising from an outdoor rock bath, a wooden veranda and warm lantern light. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

## 遊園地・お祭り（遊ぶ）

### 33. 遊園地・お祭り・春　→ `fun-spring.png`

```
A painting of a cheerful generic amusement fair with a Ferris wheel, striped tents, string lights and balloons, original designs only. It is spring: cherry and plum blossoms, fresh pale-green leaves, soft morning light.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 34. 遊園地・お祭り・夏　→ `fun-summer.png`

```
A painting of a cheerful generic amusement fair with a Ferris wheel, striped tents, string lights and balloons, original designs only. It is high summer: deep blue sky, tall white cumulus clouds, strong bright sunlight and saturated colors.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 35. 遊園地・お祭り・秋　→ `fun-autumn.png`

```
A painting of a cheerful generic amusement fair with a Ferris wheel, striped tents, string lights and balloons, original designs only. It is autumn: red and amber foliage, long golden late-afternoon light, a few falling leaves.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```

### 36. 遊園地・お祭り・冬　→ `fun-winter.png`

```
A painting of a cheerful generic amusement fair with a Ferris wheel, striped tents, string lights and balloons, original designs only. It is winter: fresh snow on the ground and rooftops, crisp cold air, pale blue light with warm glowing windows.

Painted in the style of a contemporary 2D oil painting: thick visible brushstrokes, simplified flat shapes, slightly naive perspective, warm and cheerful, like an illustration in a picture book for adults. A limited harmonious palette built around deep navy, warm gold, soft brick red and muted sage green, with plenty of light. Two small figures, a young couple seen from behind, stand together in the lower third of the frame; their faces are not visible. Wide landscape composition, horizon in the upper third, gentle depth. No text, no letters, no signs with writing, no logos, no watermark, no frame or border. Aspect ratio 4:3.
```
