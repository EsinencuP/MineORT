package org.mineort.bridge.map.export;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.BitSet;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/** Finds out which chunks of a world exist on disk. Reads only the lists at the start of the files. */
final class WorldFiles {
    private static final Pattern REGION = Pattern.compile("r\\.(-?\\d+)\\.(-?\\d+)\\.mca");
    private static final int LIST_BYTES = 4096;
    /** Where the region files of a world can be, depending on its age and dimension. */
    private static final List<String> FOLDERS = List.of("region", "DIM-1/region", "DIM1/region");

    private WorldFiles() {}

    record Region(Path file, int x, int z) {}

    /** The regions of a world, the ones closest to the middle first. */
    static List<Region> regions(Path world) throws IOException {
        List<Region> regions = new ArrayList<>();
        for (String name : FOLDERS) {
            Path folder = world.resolve(name);
            if (!Files.isDirectory(folder)) continue;
            try (Stream<Path> files = Files.list(folder)) {
                files.forEach(file -> {
                    Matcher match = REGION.matcher(file.getFileName().toString());
                    if (match.matches()) {
                        regions.add(new Region(file, Integer.parseInt(match.group(1)), Integer.parseInt(match.group(2))));
                    }
                });
            }
            break;
        }
        regions.sort(Comparator.comparingLong(r -> (long) r.x() * r.x() + (long) r.z() * r.z()));
        return regions;
    }

    /** Which of the 1024 chunks of a region are on disk. */
    static BitSet chunks(Path file) throws IOException {
        ByteBuffer list = ByteBuffer.allocate(LIST_BYTES);
        try (FileChannel channel = FileChannel.open(file)) {
            while (list.hasRemaining() && channel.read(list) >= 0) {
                // a short file has no chunks in the part that is missing
            }
        }
        BitSet present = new BitSet(1024);
        for (int i = 0; i < 1024; i++) if (list.getInt(i * 4) != 0) present.set(i);
        return present;
    }
}
