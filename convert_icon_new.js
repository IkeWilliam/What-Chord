import { Jimp } from 'jimp';

async function convert() {
  try {
    const image = await Jimp.read('temp_icon_new.jpg');
    await image
      .resize({ w: 512, h: 512 })
      .write('public/icon.png');
    console.log('Icon converted and saved to public/icon.png');
  } catch (err) {
    console.error('Error converting icon:', err);
    process.exit(1);
  }
}

convert();
