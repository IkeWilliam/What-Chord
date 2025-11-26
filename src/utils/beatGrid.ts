
export class BeatGrid {
    beats: number[];
    ppq: number;

    constructor(beats: number[], ppq: number = 480) {
        this.beats = beats;
        this.ppq = ppq;
    }

    /**
     * Convert seconds to MIDI ticks based on the beat grid.
     * Handles variable tempo by interpolating between beat timestamps.
     */
    timeToTick(time: number): number {
        if (this.beats.length < 2) return 0;

        // Find the beat segment
        // Optimization: Binary search could be used, but linear is fine for typical song lengths
        let index = 0;
        // If time is before first beat, extrapolate backwards
        if (time < this.beats[0]) {
            const beatDur = this.beats[1] - this.beats[0];
            const diff = this.beats[0] - time;
            const beatsBack = diff / beatDur;
            return -beatsBack * this.ppq;
        }

        // Find index such that beats[index] <= time < beats[index+1]
        // Or just find the last beat <= time
        for (let i = 0; i < this.beats.length - 1; i++) {
            if (time >= this.beats[i] && time < this.beats[i+1]) {
                index = i;
                break;
            }
            index = i; // Default to last segment
        }

        // If time is past the last beat, extrapolate
        if (time >= this.beats[this.beats.length - 1]) {
            const lastBeat = this.beats[this.beats.length - 1];
            const prevBeat = this.beats[this.beats.length - 2];
            const beatDur = lastBeat - prevBeat;
            const diff = time - lastBeat;
            const beatsForward = diff / beatDur;
            return (this.beats.length - 1 + beatsForward) * this.ppq;
        }

        const start = this.beats[index];
        const end = this.beats[index+1];
        const progress = (time - start) / (end - start);
        
        return (index + progress) * this.ppq;
    }

    /**
     * Quantize a tick value to the nearest grid subdivision.
     * @param tick Raw tick value
     * @param subdivision Quantize grid (e.g. 4 = quarter note, 16 = 16th note)
     * @param strength 0-1, how hard to pull towards the grid
     */
    quantize(tick: number, subdivision: number = 16, strength: number = 1.0): number {
        // Ticks per grid unit
        // PPQ is ticks per quarter note (1/4)
        // If subdivision is 16 (1/16 note), that is 1/4 of a quarter note.
        // Grid ticks = PPQ / (subdivision / 4) = PPQ * 4 / subdivision
        
        const ticksPerGrid = (this.ppq * 4) / subdivision;
        const gridIndex = Math.round(tick / ticksPerGrid);
        const targetTick = gridIndex * ticksPerGrid;
        
        return tick + (targetTick - tick) * strength;
    }
}
