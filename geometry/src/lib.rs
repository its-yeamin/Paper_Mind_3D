const CAPACITY: usize = 32768;
static mut INPUT: [f32; CAPACITY * 3] = [0.0; CAPACITY * 3];
static mut OUTPUT: [f32; CAPACITY * 3] = [0.0; CAPACITY * 3];
static mut DISTANCE: [f32; CAPACITY] = [0.0; CAPACITY];

#[no_mangle]
pub extern "C" fn capacity() -> usize {
    CAPACITY
}

#[no_mangle]
pub extern "C" fn input_ptr() -> *mut f32 {
    core::ptr::addr_of_mut!(INPUT).cast()
}

#[no_mangle]
pub extern "C" fn output_ptr() -> *mut f32 {
    core::ptr::addr_of_mut!(OUTPUT).cast()
}

// The browser writes into INPUT, calls one kernel, then reads OUTPUT synchronously.
// Kernels never retain references to JavaScript memory and this module has no threads.
#[no_mangle]
pub extern "C" fn resample(count: usize, output_count: usize) -> usize {
    if !(2..=CAPACITY).contains(&count) || !(2..=CAPACITY).contains(&output_count) {
        return 0;
    }
    let input = unsafe { core::slice::from_raw_parts(input_ptr(), count * 3) };
    let output = unsafe { core::slice::from_raw_parts_mut(output_ptr(), output_count * 3) };
    let distances = unsafe {
        core::slice::from_raw_parts_mut(core::ptr::addr_of_mut!(DISTANCE).cast::<f32>(), count)
    };
    distances[0] = 0.0;
    for (i, pair) in input.chunks_exact(3).zip(input[3..].chunks_exact(3)).enumerate() {
        let (a, b) = pair;
        let dx = a[0] - b[0];
        let dy = a[1] - b[1];
        let dz = a[2] - b[2];
        distances[i + 1] = distances[i] + (dx * dx + dy * dy + dz * dz).sqrt();
    }
    let length = distances[count - 1];
    if !length.is_finite() || length < 0.0001 {
        return 0;
    }
    let mut segment = 1;
    for (i, point) in output.chunks_exact_mut(3).enumerate() {
        let distance = length * i as f32 / (output_count - 1) as f32;
        while segment < count - 1 && distances[segment] < distance {
            segment += 1;
        }
        let start = distances[segment - 1];
        let span = distances[segment] - start;
        let t = if span > 0.0 { (distance - start) / span } else { 0.0 };
        for axis in 0..3 {
            let a = input[(segment - 1) * 3 + axis];
            let b = input[segment * 3 + axis];
            point[axis] = a + (b - a) * t;
        }
    }
    output_count
}

#[no_mangle]
pub extern "C" fn brush_weights(count: usize, x: f32, y: f32, radius: f32) -> usize {
    if count > CAPACITY || radius <= 0.0 {
        return 0;
    }
    let input = unsafe { core::slice::from_raw_parts(input_ptr(), count * 3) };
    let output = unsafe { core::slice::from_raw_parts_mut(output_ptr(), count) };
    let radius_squared = radius * radius;
    for (weight, point) in output.iter_mut().zip(input.chunks_exact(3)) {
        let dx = point[0] - x;
        let dy = point[1] - y;
        let normalized = 1.0 - (dx * dx + dy * dy) / radius_squared;
        *weight = if point[2] >= -1.0 && point[2] <= 1.0 && normalized > 0.0 {
            normalized * normalized
        } else {
            0.0
        };
    }
    count
}
