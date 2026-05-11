"""
SplitEase — Flask Backend with MongoDB
"""
import os
import secrets
from datetime import datetime
from functools import wraps

import bcrypt
from bson import ObjectId
from flask import Flask, jsonify, request, send_from_directory, session
from pymongo import MongoClient

# ---- App Setup ----
app = Flask(__name__, static_folder='.', static_url_path='')
app.secret_key = os.environ.get('SECRET_KEY', secrets.token_hex(32))

# ---- MongoDB Setup ----
MONGO_URI = os.environ.get('MONGO_URI', 'mongodb://localhost:27017')
client = MongoClient(MONGO_URI)
db = client['splitease']
users_col = db['users']
expenses_col = db['expenses']

# Create indexes
users_col.create_index('email', unique=True)
expenses_col.create_index('user_id')


# ---- Helpers ----
def serialize_doc(doc):
    """Convert MongoDB doc to JSON-serializable dict."""
    if doc is None:
        return None
    doc['_id'] = str(doc['_id'])
    if 'user_id' in doc:
        doc['user_id'] = str(doc['user_id'])
    return doc


def login_required(f):
    """Decorator to protect routes that need authentication."""
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Not authenticated'}), 401
        return f(*args, **kwargs)
    return decorated


# ---- Static File Routes ----
@app.route('/')
def serve_index():
    if 'user_id' not in session:
        return send_from_directory('.', 'login.html')
    return send_from_directory('.', 'index.html')


@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('.', path)


# ---- Auth Routes ----
@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not name or not email or not password:
        return jsonify({'error': 'All fields are required'}), 400

    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400

    # Check if email already exists
    if users_col.find_one({'email': email}):
        return jsonify({'error': 'Email already registered'}), 409

    # Hash password and save
    pw_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())
    result = users_col.insert_one({
        'name': name,
        'email': email,
        'password': pw_hash,
        'created_at': datetime.utcnow(),
    })

    session['user_id'] = str(result.inserted_id)
    session['user_name'] = name
    session['user_email'] = email

    return jsonify({'message': 'Account created', 'user': {'name': name, 'email': email}}), 201


@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password required'}), 400

    user = users_col.find_one({'email': email})
    if not user:
        return jsonify({'error': 'Invalid email or password'}), 401

    if not bcrypt.checkpw(password.encode('utf-8'), user['password']):
        return jsonify({'error': 'Invalid email or password'}), 401

    session['user_id'] = str(user['_id'])
    session['user_name'] = user['name']
    session['user_email'] = user['email']

    return jsonify({'message': 'Login successful', 'user': {'name': user['name'], 'email': user['email']}}), 200


@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out'}), 200


@app.route('/api/me', methods=['GET'])
@login_required
def get_me():
    return jsonify({
        'name': session.get('user_name'),
        'email': session.get('user_email'),
    })


# ---- Expense Routes ----
@app.route('/api/expenses', methods=['GET'])
@login_required
def get_expenses():
    user_id = session['user_id']
    docs = expenses_col.find({'user_id': user_id}).sort('created_at', -1)
    return jsonify([serialize_doc(d) for d in docs])


@app.route('/api/expenses', methods=['POST'])
@login_required
def create_expense():
    data = request.get_json()
    title = data.get('title', '').strip()
    date = data.get('date', '')
    people = data.get('people', [])

    if not title:
        return jsonify({'error': 'Title is required'}), 400
    if len(people) < 2:
        return jsonify({'error': 'Need at least 2 people'}), 400

    total = sum(p.get('amount', 0) for p in people)
    if total <= 0:
        return jsonify({'error': 'Total must be greater than 0'}), 400

    doc = {
        'user_id': session['user_id'],
        'title': title,
        'date': date,
        'people': people,
        'total': total,
        'per_person': total / len(people),
        'created_at': datetime.utcnow(),
    }
    result = expenses_col.insert_one(doc)
    doc['_id'] = str(result.inserted_id)
    return jsonify(serialize_doc(doc)), 201


@app.route('/api/expenses/<expense_id>', methods=['DELETE'])
@login_required
def delete_expense(expense_id):
    try:
        oid = ObjectId(expense_id)
    except Exception:
        return jsonify({'error': 'Invalid ID'}), 400

    result = expenses_col.delete_one({'_id': oid, 'user_id': session['user_id']})
    if result.deleted_count == 0:
        return jsonify({'error': 'Not found'}), 404
    return jsonify({'message': 'Deleted'}), 200


@app.route('/api/expenses', methods=['DELETE'])
@login_required
def clear_expenses():
    expenses_col.delete_many({'user_id': session['user_id']})
    return jsonify({'message': 'All expenses cleared'}), 200


# ---- Run ----
if __name__ == '__main__':
    print('\n  SplitEase server running at http://localhost:5000\n')
    app.run(host='0.0.0.0', port=5000, debug=True)
