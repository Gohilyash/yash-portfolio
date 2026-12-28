# Yash portfolio

A portfolio site with an admin console. You change text, projects, tools, colours and section order in the browser at `/admin`. No code needed.

| Part | Built with |
|---|---|
| Site | HTML and CSS made by the server, GSAP 3 for animation |
| Admin console | Plain JavaScript, forms built from `shared/schema.js` |
| Backend | Node.js 24, Express 5 |
| Database | SQLite, one file in a Docker volume |
| Hosting | Docker Compose, with Caddy for automatic HTTPS |

## Put it on a GCP VM

### 1. Create the VM

In the Google Cloud console, open **Compute Engine > VM instances > Create instance**:

- Region: `asia-south1` (Mumbai)
- Machine type: `e2-small`
- Boot disk: Ubuntu 24.04 LTS, x86/64, 20 GB
- Firewall: tick **Allow HTTP traffic** and **Allow HTTPS traffic**
- Networking > Network interface > External IPv4 address: **Reserve static external IP address**

Or do the same in Cloud Shell:

```bash
gcloud compute addresses create portfolio-ip --region=asia-south1
gcloud compute instances create portfolio \
  --zone=asia-south1-a --machine-type=e2-small \
  --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud \
  --boot-disk-size=20GB --address=portfolio-ip --tags=http-server,https-server
gcloud compute firewall-rules create portfolio-web \
  --allow=tcp:80,tcp:443,udp:443 --target-tags=http-server,https-server
```

A VM and a static IP cost money while they exist. Set a budget alert under **Billing > Budgets & alerts**.

### 2. Copy the project to the VM

Click **SSH** beside the VM, then **Upload file** and choose `yash-portfolio.zip`. In that SSH window:

```bash
sudo apt-get update && sudo apt-get install -y unzip
unzip yash-portfolio.zip && cd yash-portfolio
```

### 3. Start it

```bash
bash deploy/setup-vm.sh
```

The script installs Docker, builds the site, asks you for an admin password, and prints your two addresses:

- `https://34-100-0-1.sslip.io` is your site. `sslip.io` is a free service that turns an IP address into a name, so HTTPS works before you own a domain.
- `https://34-100-0-1.sslip.io/admin` is the admin console.

### 4. Use your own domain, when you have one

Add an `A` record for the domain that points to the VM's IP, wait until it resolves, then run:

```bash
bash deploy/setup-vm.sh yourdomain.in
```

## Use the admin console

1. Pick a section on the left and edit it. The draft saves by itself, and the preview updates.
2. Select **Publish** to make the draft live.
3. **History** keeps your last 100 published versions. Restore one if you change your mind.
4. **Messages** holds what visitors send from your contact form. It does not send you an email, so check it.
5. **Look** changes colours, section order and visibility. Custom CSS can change any other part of the design.
6. **Settings** has your resume PDF, a content download and your password.

An empty field does not appear on the site.

## Daily operations on the VM

Run these inside the `yash-portfolio` folder.

| Task | Command |
|---|---|
| See what is running | `sudo docker compose ps` |
| Read the logs | `sudo docker compose logs -f` |
| Restart | `sudo docker compose restart` |
| Apply a code change | `sudo docker compose up -d --build` |
| Back up now | `bash deploy/backup.sh` |
| Forgotten password | `sudo docker compose exec -it app node scripts/set-password.js` |

Your content is in the Docker volume `portfolio_data`. Rebuilding keeps it. **`docker compose down -v` deletes it.**

To back up every night at 02:15, run `crontab -e` and add the line below with your own username. Download a copy from the VM now and then, because a backup on the same disk does not survive losing the VM.

```
15 2 * * * cd /home/YOUR_USER/yash-portfolio && bash deploy/backup.sh >> backup.log 2>&1
```

To restore a backup:

```bash
sudo docker compose stop app
sudo docker compose run --rm --no-deps app sh -c 'rm -f /data/portfolio.db-wal /data/portfolio.db-shm'
sudo docker compose cp backups/FILE.db app:/data/portfolio.db
sudo docker compose run --rm --no-deps --user root --cap-add CHOWN app chown node:node /data/portfolio.db
sudo docker compose start app
```

## If something does not work

- **The site does not open:** check that HTTP and HTTPS are allowed for the VM, then read `sudo docker compose logs web`.
- **Certificate errors:** `sslip.io` names share a certificate limit with other people. Wait an hour, or use your own domain.
- **Admin without HTTPS:** login is refused over plain http on purpose. Use a tunnel from your computer, then open `http://localhost:8080/admin`:
  `gcloud compute ssh portfolio --zone=asia-south1-a -- -L 8080:localhost:8080`

## Run it on your own computer

Install Node.js 24, then:

```bash
npm install
npm run set-password
npm run dev
```

Open `http://localhost:8080` and `http://localhost:8080/admin`. Run the tests with `npm test`.

## Where the code is

```
server/app.js       web addresses (API), login, security headers
server/db.js        database: drafts, versions, messages, sessions
server/render.js    turns the content into the public page
server/seed.js      first content of a new site
shared/schema.js    every editable field, used by the admin and the server
public/site.css     design          public/site.js    animations
public/admin.*      admin console
deploy/             VM setup and backup scripts
.github/workflows/  tests and a Docker build on every push
```
