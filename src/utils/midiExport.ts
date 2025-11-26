import { Midi } from '@tonejs/midi';
import { ChordEvent } from './audioAnalysis';
import { BeatGrid } from './beatGrid';

export interface MidiExportOptions {
    quantize?: boolean;
    quantizeSubdivision?: number; // e.g. 16 for 1/16th note
    quantizeStrength?: number; // 0-1
    ppq?: number;
}

export function generateMidi(
    chords: ChordEvent[], 
    beats: number[], 
    options: MidiExportOptions = {}
): Blob {
  const { 
      quantize = true, 
      quantizeSubdivision = 96, // High resolution default (1/96 note)
      quantizeStrength = 1.0,
      ppq = 480 
  } = options;

  const midi = new Midi();
  
  // Set Tempo Map
  // We need to calculate tempo changes based on beats
  if (beats.length > 1) {
      for (let i = 0; i < beats.length - 1; i++) {
          const duration = beats[i+1] - beats[i];
          const bpm = 60 / duration;
          // Tonejs/midi handles tempo map via setTempo(bpm, time)
          midi.header.setTempos([{ bpm, ticks: i * ppq }]); // Simplified: assume constant PPQ mapping
          // Actually, midi.header.setTempos expects absolute time or ticks.
          // Better to let the BeatGrid handle the time-to-tick conversion and just set a base tempo or map it if supported.
          // @tonejs/midi might not support complex variable tempo maps easily in construction.
          // Let's stick to a single average BPM for the header if we want compatibility, 
          // OR try to add multiple tempo events.
      }
      // For now, let's use the average BPM for the file to keep it simple, 
      // but place notes at the correct TICK positions derived from the beat grid.
      // This ensures they align with the grid even if the MIDI file tempo is constant.
      // Wait, if MIDI tempo is constant but audio wasn't, the notes will be out of sync with audio in a DAW unless the DAW warps audio.
      // BUT, if we want the MIDI to be "on grid", we usually want the MIDI to follow the grid.
      
      // Strategy: 
      // 1. Create BeatGrid from detected beats.
      // 2. Convert chord times to Ticks using BeatGrid.
      // 3. Quantize Ticks.
      // 4. Add notes at Quantized Ticks.
  }

  const beatGrid = new BeatGrid(beats, ppq);
  const track = midi.addTrack();
  
  chords.forEach(chord => {
    // Convert start/end time to ticks
    let startTick = beatGrid.timeToTick(chord.time);
    let endTick = beatGrid.timeToTick(chord.time + chord.duration);
    
    if (quantize) {
        startTick = beatGrid.quantize(startTick, quantizeSubdivision, quantizeStrength);
        endTick = beatGrid.quantize(endTick, quantizeSubdivision, quantizeStrength);
    }
    
    const durationTicks = Math.max(0, endTick - startTick);
    
    chord.notes.forEach(note => {
      track.addNote({
        name: note,
        ticks: Math.round(startTick),
        durationTicks: Math.round(durationTicks),
        velocity: 0.8
      });
    });
  });
  
  const array = midi.toArray();
  return new Blob([array], { type: 'audio/midi' });
}
