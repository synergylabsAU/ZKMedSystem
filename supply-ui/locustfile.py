from locust import HttpUser, task, between
import csv, random

# --- Load sample serials from batches.csv ---
serials = []
with open("batches.csv", "r") as f:
    reader = csv.DictReader(f)
    for row in reader:
        serials.append(row["serial"])


class SupplyChainUser(HttpUser):
    # each fake user waits 1–3 seconds between actions
    wait_time = between(1, 3)

    # --- TASK 1: load the dashboard ---
    @task(2)  # weight=2, runs more often
    def load_dashboard(self):
        self.client.get("http://localhost:5173/dashboard/")

    # --- TASK 2: verify medicine serials ---
    @task(3)  # weight=3, runs most often
    def verify_batch(self):
        serial = random.choice(serials)   # pick one serial at random
        self.client.get(f"http://localhost:5173/verifier?serial={serial}")

    # --- TASK 3: simulate batch registration page ---
    @task(1)
    def load_register_page(self):
        self.client.get("http://localhost:5173/register")

    # --- TASK 4: simulate recall panel (regulator) ---
    @task(1)
    def load_recall_page(self):
        self.client.get("http://localhost:5173/recall")
