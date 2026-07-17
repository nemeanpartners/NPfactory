async function run() {
  try {
    const res = await fetch('http://localhost:3000/api/admin/upgrade-all');
    const data = await res.json();
    console.log('Result:', data);
  } catch(e) {
    console.error('Error:', e);
  }
}
run();
